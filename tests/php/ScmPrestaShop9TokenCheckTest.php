<?php
/**
 * OpenSpec change fix-ps9-admin-token, design D1 amended (2.4.1). On PrestaShop 9.1.5 the core answers a legacy module URL with
 * a 308 that adds a fresh, valid `_token`, also when `token` is wrong, and UserTokenManager::isTokenValid() looks at `_token`
 * first. ScmPrestaShop9TokenCheck is the 9.x check behind ScmAdminToken:
 *
 *   new ScmPrestaShop9TokenCheck($userTokenManager, $requestStack); __invoke($posted): bool
 *
 *  - the posted value must be a non-empty string equal (hash_equals) to the main request's `token` (Request::get(): attributes,
 *    then query, then the request body); otherwise it is rejected and the manager is not asked;
 *  - then $userTokenManager->isTokenValid() answers, while the main request's query has no `_token`;
 *  - `_token` is put back with its original value afterwards on success, on rejection and when the manager throws (the exception
 *    propagates); a request that had no `_token` gets none; getMainRequest() is the request used.
 *
 * Plain PHP fakes mimic the minimal Symfony API (ParameterBag has/get/set/remove, Request::get, RequestStack::getMainRequest).
 */
use PHPUnit\Framework\TestCase;

final class ScmPrestaShop9TokenCheckFakeBag
{
    private $values;

    public function __construct(array $values = [])
    {
        $this->values = $values;
    }

    public function has($key)
    {
        return array_key_exists($key, $this->values);
    }

    public function get($key, $default = null)
    {
        return $this->has($key) ? $this->values[$key] : $default;
    }

    public function set($key, $value)
    {
        $this->values[$key] = $value;
    }

    public function remove($key)
    {
        unset($this->values[$key]);
    }
}

final class ScmPrestaShop9TokenCheckFakeRequest
{
    public $query;
    public $request;

    public function __construct(array $query, array $body = [])
    {
        $this->query = new ScmPrestaShop9TokenCheckFakeBag($query);
        $this->request = new ScmPrestaShop9TokenCheckFakeBag($body);
    }

    /** Symfony Request::get(): attributes (none here), then the query, then the request body. */
    public function get($key, $default = null)
    {
        if ($this->query->has($key)) {
            return $this->query->get($key);
        }

        return $this->request->get($key, $default);
    }
}

final class ScmPrestaShop9TokenCheckFakeRequestStack
{
    public $mainRequestCalls = 0;
    private $main;

    public function __construct($main)
    {
        $this->main = $main;
    }

    public function getMainRequest()
    {
        $this->mainRequestCalls++;

        return $this->main;
    }

    /** A different request than the main one: the check must not use it. */
    public function getCurrentRequest()
    {
        return new ScmPrestaShop9TokenCheckFakeRequest(['token' => 'sub-request-token']);
    }
}

final class ScmPrestaShop9TokenCheckFakeUserTokenManager
{
    public $calls = 0;
    /** @var array the `_token` seen by each call: ['present' => bool, 'value' => mixed] */
    public $seenWhileRunning = [];
    private $request;
    private $answer;
    private $exception;

    public function __construct($request, $answer, $exception = null)
    {
        $this->request = $request;
        $this->answer = $answer;
        $this->exception = $exception;
    }

    public function isTokenValid()
    {
        $this->calls++;
        $this->seenWhileRunning[] = ['present' => $this->request->query->has('_token'), 'value' => $this->request->query->get('_token')];
        if ($this->exception !== null) {
            throw $this->exception;
        }

        return $this->answer;
    }
}

final class ScmPrestaShop9TokenCheckTest extends TestCase
{
    const POSTED = 'abc.def.ghi';
    const CORE_TOKEN = 'core-added-fresh-token';

    private function check(array $query, $answer, array $body = [], $exception = null)
    {
        $request = new ScmPrestaShop9TokenCheckFakeRequest($query, $body);
        $stack = new ScmPrestaShop9TokenCheckFakeRequestStack($request);
        $manager = new ScmPrestaShop9TokenCheckFakeUserTokenManager($request, $answer, $exception);

        return [new ScmPrestaShop9TokenCheck($manager, $stack), $manager, $request, $stack];
    }

    public function testAcceptsWhenThePostedValueIsTheRequestTokenAndTheManagerSaysValid()
    {
        list($check, $manager) = $this->check(['token' => self::POSTED, '_token' => self::CORE_TOKEN], true);

        $this->assertTrue($check(self::POSTED));
        $this->assertSame(1, $manager->calls);
    }

    public function testAcceptsATokenThatArrivesInTheRequestBodyOnly()
    {
        list($check) = $this->check([], true, ['token' => self::POSTED]);

        $this->assertTrue($check(self::POSTED));
    }

    public function testRejectsWhenTheManagerSaysInvalid()
    {
        list($check, $manager) = $this->check(['token' => self::POSTED, '_token' => self::CORE_TOKEN], false);

        $this->assertFalse($check(self::POSTED));
        $this->assertSame(1, $manager->calls);
    }

    /** @dataProvider postedValueThatIsNotTheRequestTokenProvider */
    public function testRejectsWithoutAskingTheManagerWhenThePostedValueIsNotTheRequestToken($posted)
    {
        list($check, $manager) = $this->check(['token' => self::POSTED, '_token' => self::CORE_TOKEN], true);

        $this->assertFalse($check($posted));
        $this->assertSame(0, $manager->calls);
    }

    public function postedValueThatIsNotTheRequestTokenProvider()
    {
        return [
            'another value' => ['wrongtoken0000'],
            'one character changed' => ['abc.def.ghh'],
            'one character longer' => [self::POSTED . 'x'],
            'upper case' => [strtoupper(self::POSTED)],
            'the core-added _token instead' => [self::CORE_TOKEN],
            'empty string' => [''],
            'null' => [null],
            'array' => [[self::POSTED]],
            'int' => [0],
        ];
    }

    public function testRejectsWhenTheRequestHasNoTokenParameter()
    {
        list($check, $manager) = $this->check(['_token' => self::CORE_TOKEN], true);

        $this->assertFalse($check(self::POSTED));
        $this->assertFalse($check(''));
        $this->assertSame(0, $manager->calls);
    }

    public function testTheManagerRunsWithoutTheCoreAddedToken()
    {
        list($check, $manager) = $this->check(['token' => self::POSTED, '_token' => self::CORE_TOKEN], true);

        $check(self::POSTED);

        $this->assertSame([['present' => false, 'value' => null]], $manager->seenWhileRunning);
    }

    public function testTheCoreAddedTokenIsRestoredAfterAnAcceptedCheck()
    {
        list($check, , $request) = $this->check(['token' => self::POSTED, '_token' => self::CORE_TOKEN], true);

        $check(self::POSTED);

        $this->assertTrue($request->query->has('_token'));
        $this->assertSame(self::CORE_TOKEN, $request->query->get('_token'));
    }

    public function testTheCoreAddedTokenIsRestoredAfterARejectionByTheManager()
    {
        list($check, , $request) = $this->check(['token' => self::POSTED, '_token' => self::CORE_TOKEN], false);

        $check(self::POSTED);

        $this->assertSame(self::CORE_TOKEN, $request->query->get('_token'));
    }

    public function testTheCoreAddedTokenIsUntouchedWhenThePostedValueIsRejectedEarly()
    {
        list($check, , $request) = $this->check(['token' => self::POSTED, '_token' => self::CORE_TOKEN], true);

        $check('wrongtoken0000');

        $this->assertSame(self::CORE_TOKEN, $request->query->get('_token'));
    }

    public function testTheCoreAddedTokenIsRestoredAndTheExceptionPropagatesWhenTheManagerThrows()
    {
        $failure = new RuntimeException('csrf service unavailable');
        list($check, , $request) = $this->check(['token' => self::POSTED, '_token' => self::CORE_TOKEN], true, [], $failure);

        try {
            $check(self::POSTED);
            $this->fail('the manager exception must propagate');
        } catch (RuntimeException $e) {
            $this->assertSame($failure, $e);
        }

        $this->assertSame(self::CORE_TOKEN, $request->query->get('_token'));
    }

    public function testNoCoreAddedTokenIsInventedWhenTheRequestHadNone()
    {
        list($check, $manager, $request) = $this->check(['token' => self::POSTED], true);

        $check(self::POSTED);

        $this->assertFalse($request->query->has('_token'));
        $this->assertSame([['present' => false, 'value' => null]], $manager->seenWhileRunning);
    }

    public function testAnEmptyCoreAddedTokenIsRestoredAsItWas()
    {
        list($check, , $request) = $this->check(['token' => self::POSTED, '_token' => ''], true);

        $check(self::POSTED);

        $this->assertTrue($request->query->has('_token'));
        $this->assertSame('', $request->query->get('_token'));
    }

    public function testTheMainRequestIsTheOneUsed()
    {
        list($check, , , $stack) = $this->check(['token' => self::POSTED], true);

        $check(self::POSTED);

        $this->assertGreaterThanOrEqual(1, $stack->mainRequestCalls);
        $this->assertFalse($check('sub-request-token'), 'the token of another request is not the request token');
    }

    public function testRejectsWithoutAskingTheManagerWhenThereIsNoMainRequest()
    {
        $manager = new ScmPrestaShop9TokenCheckFakeUserTokenManager(new ScmPrestaShop9TokenCheckFakeRequest([]), true);
        $check = new ScmPrestaShop9TokenCheck($manager, new ScmPrestaShop9TokenCheckFakeRequestStack(null));

        $this->assertFalse($check(self::POSTED));
        $this->assertSame(0, $manager->calls);
    }
}
