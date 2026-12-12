<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, red-team finding privacy L2 (design D33, D39).
 *
 * psgdpr records an erasure as done when the hook answers json_encode(true). The module's hookActionDeleteGDPRCustomer
 * must answer true only for a recognised psgdpr shape ($params[0] is a customer id string, ['email' => ...] or
 * ['phone' => ...]); any other argument gets the module's JSON error string and deletes nothing.
 *
 * The module class needs PrestaShop to load, so the real source of the handler and its helpers is cut out of
 * scm_cookieconsent.php and evaluated in a harness class with small stand-ins for Customer, Validate, Db and
 * PrestaShopLogger. The code under test is the production code, not a copy.
 */
use PHPUnit\Framework\TestCase;

if (!defined('_DB_PREFIX_')) {
    define('_DB_PREFIX_', 'ps_');
}

if (!class_exists('PrestaShopLogger', false)) {
    class PrestaShopLogger
    {
        public static $logs = [];

        public static function addLog($message, $severity = 1)
        {
            self::$logs[] = $message;
        }
    }
}

if (!class_exists('Validate', false)) {
    class Validate
    {
        public static function isEmail($email)
        {
            return filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
        }
    }
}

if (!class_exists('Customer', false)) {
    class Customer
    {
        /** @var array e-mail => rows of ['id_customer' => n] */
        public static $byEmail = [];
        public static $emailLookups = [];
        public $id = 0;

        public static function getCustomersByEmail($email)
        {
            self::$emailLookups[] = $email;

            return isset(self::$byEmail[$email]) ? self::$byEmail[$email] : [];
        }
    }
}

if (!class_exists('Db', false)) {
    class Db
    {
        /** @var Db|null */
        private static $instance;
        /** @var string[] */
        public $queries = [];
        /** @var array[] id_order rows the next order lookup answers */
        public $orderRows = [];

        public static function getInstance()
        {
            if (self::$instance === null) {
                self::$instance = new self();
            }

            return self::$instance;
        }

        public static function reset()
        {
            self::$instance = new self();
        }

        public function executeS($sql)
        {
            $this->queries[] = $sql;

            return $this->orderRows;
        }
    }
}

final class ScmGdprRecordingExecutor implements ScmSqlExecutor
{
    /** @var string[] */
    public $statements = [];
    /** @var bool */
    public $succeeds = true;

    public function execute($sql)
    {
        $this->statements[] = $sql;

        return $this->succeeds;
    }

    public function affectedRows()
    {
        return 1;
    }

    public function fetchRow($sql)
    {
        return null;
    }

    public function quote($value)
    {
        return "'" . addslashes((string) $value) . "'";
    }
}

final class ScmGdprHookAnswerTest extends TestCase
{
    const ROOT = __DIR__ . '/../..';
    const HARNESS = 'ScmGdprHandlerHarness';
    const TABLE = 'ps_scm_cookie_purchase';

    /** @var object */
    private $module;
    /** @var ScmGdprRecordingExecutor */
    private $executor;

    public static function setUpBeforeClass(): void
    {
        if (class_exists(self::HARNESS, false)) {
            return;
        }
        $source = (string) file_get_contents(self::ROOT . '/scm_cookieconsent.php');
        $methods = '';
        foreach (['hookActionDeleteGDPRCustomer', 'hookActionObjectCustomerDeleteAfter', 'customerIdsOfGdprRequest', 'customerIdsWithEmail', 'orderIdsOfCustomers'] as $name) {
            $methods .= self::methodSource($source, $name) . "\n";
        }
        eval('final class ' . self::HARNESS . " {\n"
            . "    public \$executor;\n"
            . "    public function purchaseLedger() { return new ScmPurchaseLedger(\$this->executor, '" . self::TABLE . "'); }\n"
            . "    public function l(\$text) { return \$text; }\n"
            . $methods
            . '}');
    }

    private static function methodSource($source, $name)
    {
        $start = strpos($source, 'function ' . $name . '(');
        self::assertNotFalse($start, 'precondition: ' . $name . ' exists in the module');
        $next = preg_match('/\n    (?:\/\*\*|public |private |protected )/', $source, $match, PREG_OFFSET_CAPTURE, $start + 10) ? $match[0][1] : strlen($source);
        $visibility = preg_match('/(public|private|protected)\s+(?:static\s+)?$/', substr($source, max(0, $start - 20), 20), $found) ? $found[1] : 'public';

        return $visibility . ' ' . substr($source, $start, $next - $start);
    }

    protected function setUp(): void
    {
        PrestaShopLogger::$logs = [];
        Customer::$byEmail = [];
        Customer::$emailLookups = [];
        Db::reset();
        $this->executor = new ScmGdprRecordingExecutor();
        $class = self::HARNESS;
        $this->module = new $class();
        $this->module->executor = $this->executor;
    }

    private function deletes()
    {
        return array_values(array_filter($this->executor->statements, function ($sql) {
            return stripos($sql, 'DELETE') === 0;
        }));
    }

    private function assertIsTheErrorAnswer($answer)
    {
        $this->assertIsString($answer);
        $decoded = json_decode($answer, true);
        $this->assertIsString($decoded, 'the error answer is a JSON string, not true');
        $this->assertNotSame('', trim($decoded));
        $this->assertNotSame('true', $answer);
    }

    public function unrecognisedArgumentProvider()
    {
        return [
            'a bare e-mail string' => [['jan@example.com']],
            'an id array' => [[['id' => 5]]],
            'an id_customer array' => [[['id_customer' => 5]]],
            'null' => [[null]],
            'an empty array as the data' => [[[]]],
            'no data at all' => [[]],
            'a bare integer' => [[5]],
            'a negative id string' => [['-5']],
            'a non numeric string' => [['abc']],
            'customer id zero' => [['0']],
            'customer id with leading zeros only' => [['000']],
            'an e-mail that is not valid' => [[['email' => 'not-an-email']]],
            'an empty e-mail' => [[['email' => '']]],
            'an e-mail key that is not a string' => [[['email' => ['jan@example.com']]]],
            'params that are not an array' => ['5'],
        ];
    }

    /**
     * @dataProvider unrecognisedArgumentProvider
     */
    public function testAnUnrecognisedArgumentAnswersTheErrorStringAndDeletesNothing($params)
    {
        Db::getInstance()->orderRows = [['id_order' => '11']];
        Customer::$byEmail['jan@example.com'] = [['id_customer' => '5']];

        $answer = $this->module->hookActionDeleteGDPRCustomer($params);

        $this->assertIsTheErrorAnswer($answer);
        $this->assertSame([], $this->deletes(), 'nothing is deleted');
        $this->assertSame([], Db::getInstance()->queries, 'no order lookup for an argument that names no customer');
    }

    public function testAnInvalidEmailIsNotLookedUp()
    {
        $this->module->hookActionDeleteGDPRCustomer([['email' => 'not-an-email']]);

        $this->assertSame([], Customer::$emailLookups, 'no customer lookup for an address that is not an e-mail');
    }

    public function testTheCoreDeleteHookDeletesTheOrdersOfTheDeletedCustomer()
    {
        $customer = new Customer();
        $customer->id = 7;
        Db::getInstance()->orderRows = [['id_order' => '31']];

        $this->module->hookActionObjectCustomerDeleteAfter(['object' => $customer]);

        $this->assertCount(1, $this->deletes());
        $this->assertStringContainsString('IN (31)', $this->deletes()[0]);
        $this->assertMatchesRegularExpression('/id_customer` IN \(7\)/', Db::getInstance()->queries[0]);
    }

    public function coreHookWithoutACustomerProvider()
    {
        return [
            'no object key' => [[]],
            'object is not a customer' => [['object' => new stdClass()]],
            'object is null' => [['object' => null]],
            'customer without an id' => [['object' => new Customer()]],
            'params not an array' => ['x'],
        ];
    }

    /**
     * @dataProvider coreHookWithoutACustomerProvider
     */
    public function testTheCoreDeleteHookDoesNothingWithoutACustomerWithAnId($params)
    {
        $this->module->hookActionObjectCustomerDeleteAfter($params);

        $this->assertSame([], Db::getInstance()->queries);
        $this->assertSame([], $this->deletes());
    }

    public function testACustomerIdStringDeletesTheLedgerRowsOfThatCustomersOrders()
    {
        Db::getInstance()->orderRows = [['id_order' => '11'], ['id_order' => '12']];

        $answer = $this->module->hookActionDeleteGDPRCustomer(['5']);

        $this->assertSame(json_encode(true), $answer);
        $this->assertCount(1, $this->deletes());
        $this->assertMatchesRegularExpression('/^DELETE FROM `?' . self::TABLE . '`? WHERE `?id_order`? IN \( ?11, ?12 ?\)$/', $this->deletes()[0]);
        $this->assertMatchesRegularExpression('/id_customer` IN \(5\)/', Db::getInstance()->queries[0], 'only that customer\'s orders are read');
    }

    public function testAnEmailRequestDeletesTheLedgerRowsOfTheCustomersWithThatEmail()
    {
        Customer::$byEmail['jan@example.com'] = [['id_customer' => '5'], ['id_customer' => '8']];
        Db::getInstance()->orderRows = [['id_order' => '21']];

        $answer = $this->module->hookActionDeleteGDPRCustomer([['email' => 'jan@example.com']]);

        $this->assertSame(json_encode(true), $answer);
        $this->assertSame(['jan@example.com'], Customer::$emailLookups);
        $this->assertCount(1, $this->deletes());
        $this->assertStringContainsString('IN (21)', $this->deletes()[0]);
        $this->assertMatchesRegularExpression('/id_customer` IN \(5,8\)/', Db::getInstance()->queries[0]);
    }

    public function testAPhoneRequestAnswersTrueAndDeletesNothing()
    {
        $answer = $this->module->hookActionDeleteGDPRCustomer([['phone' => '+48000000000']]);

        $this->assertSame(json_encode(true), $answer);
        $this->assertSame([], $this->deletes());
        $this->assertSame([], Db::getInstance()->queries);
        $this->assertSame([], Customer::$emailLookups);
    }

    public function testAFailingDeleteAnswersTheErrorString()
    {
        Db::getInstance()->orderRows = [['id_order' => '11']];
        $this->executor->succeeds = false;

        $this->assertIsTheErrorAnswer($this->module->hookActionDeleteGDPRCustomer(['5']));
        $this->assertNotSame([], PrestaShopLogger::$logs, 'the failure is logged');
    }
}
