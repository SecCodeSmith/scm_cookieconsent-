<?php
/**
 * OpenSpec change add-consent-records, design.md C2 "ScmConsentRecordRequest" and C11.
 *
 * parse($rawBody): shape checks only, no database. A body of at most 2048 bytes; json_decode(..., true, 8) gives an array;
 * the key set is exactly action, granted, banner_version plus optionally consent_id (so an extra key, a missing key and
 * consent_id: null all fail); granted is a JSON list of at most 20 PHP integers between 1 and 2147483647 without duplicates.
 */
use PHPUnit\Framework\TestCase;

final class ScmConsentRecordRequestTest extends TestCase
{
    const CONSENT_ID = '0123456789abcdef0123456789abcdef';
    const VERSION = 'fedcba9876543210';

    private static function body(array $overrides = [], array $remove = [])
    {
        $data = array_merge([
            'consent_id' => self::CONSENT_ID,
            'action' => 'save_selection',
            'granted' => [4, 3],
            'banner_version' => self::VERSION,
        ], $overrides);
        foreach ($remove as $key) {
            unset($data[$key]);
        }

        return json_encode($data);
    }

    public function testParseAcceptsTheContractedShape()
    {
        $request = ScmConsentRecordRequest::parse(self::body());

        $this->assertSame(self::CONSENT_ID, $request->consentId());
        $this->assertSame('save_selection', $request->action());
        $this->assertSame([3, 4], $request->grantedKeys());
        $this->assertSame(self::VERSION, $request->bannerVersion());
    }

    public function testParseAcceptsABodyWithoutConsentIdAndAnEmptyGrantedList()
    {
        $request = ScmConsentRecordRequest::parse(self::body(['granted' => [], 'action' => 'reject_optional'], ['consent_id']));

        $this->assertNull($request->consentId());
        $this->assertSame([], $request->grantedKeys());
        $this->assertSame('reject_optional', $request->action());
    }

    public function testParseAcceptsEveryContractedAction()
    {
        foreach (['accept_all', 'reject_optional', 'save_selection'] as $action) {
            $this->assertSame($action, ScmConsentRecordRequest::parse(self::body(['action' => $action]))->action());
        }
    }

    public function testParseAcceptsTheBoundaryCategoryIds()
    {
        $request = ScmConsentRecordRequest::parse(self::body(['granted' => [2147483647, 1]]));

        $this->assertSame([1, 2147483647], $request->grantedKeys());
    }

    public function testParseAcceptsSpacesAroundTheJson()
    {
        $request = ScmConsentRecordRequest::parse(" \n" . self::body() . "\n ");

        $this->assertSame('save_selection', $request->action());
    }

    /** @dataProvider badShapeProvider */
    public function testRejectsExtraMissingOrNullFields($raw)
    {
        $this->expectException(InvalidArgumentException::class);
        ScmConsentRecordRequest::parse($raw);
    }

    public function badShapeProvider()
    {
        return [
            'an extra key' => [self::body(['ip' => '192.0.2.1'])],
            'an extra key named like a column' => [self::body(['id_shop' => 1])],
            'action missing' => [self::body([], ['action'])],
            'granted missing' => [self::body([], ['granted'])],
            'banner_version missing' => [self::body([], ['banner_version'])],
            'consent_id null' => [self::body(['consent_id' => null])],
            'an empty object' => ['{}'],
            'an empty list' => ['[]'],
            'a list instead of an object' => ['["accept_all", [], "fedcba9876543210"]'],
            'not json' => ['not json'],
            'an empty body' => [''],
            'a json string' => ['"accept_all"'],
            'a json number' => ['1'],
            'a json null' => ['null'],
            'a truncated body' => ['{"action":"accept_all","granted":[],"banner_version":"fedcba9876543210"'],
        ];
    }

    /** @dataProvider nonStringBodyProvider */
    public function testRejectsABodyThatIsNotAString($raw)
    {
        $this->expectException(InvalidArgumentException::class);
        ScmConsentRecordRequest::parse($raw);
    }

    public function nonStringBodyProvider()
    {
        return [[null], [false], [['action' => 'accept_all']], [12]];
    }

    /** @dataProvider badTypesProvider */
    public function testRejectsBadTypesActionsAndPatterns(array $overrides)
    {
        $this->expectException(InvalidArgumentException::class);
        ScmConsentRecordRequest::parse(self::body($overrides));
    }

    public function badTypesProvider()
    {
        return [
            'unknown action' => [['action' => 'accept_some']],
            'action in upper case' => [['action' => 'ACCEPT_ALL']],
            'empty action' => [['action' => '']],
            'numeric action' => [['action' => 1]],
            'null action' => [['action' => null]],
            'list action' => [['action' => ['accept_all']]],
            'version upper case' => [['banner_version' => strtoupper(self::VERSION)]],
            'version too short' => [['banner_version' => substr(self::VERSION, 0, 15)]],
            'version too long' => [['banner_version' => self::VERSION . '0']],
            'version with a line feed' => [['banner_version' => substr(self::VERSION, 0, 15) . "\n"]],
            'numeric version' => [['banner_version' => 1234567890123456]],
            'null version' => [['banner_version' => null]],
            'consent id upper case' => [['consent_id' => strtoupper(self::CONSENT_ID)]],
            'consent id too short' => [['consent_id' => substr(self::CONSENT_ID, 0, 31)]],
            'consent id too long' => [['consent_id' => self::CONSENT_ID . '0']],
            'consent id with a line feed' => [['consent_id' => substr(self::CONSENT_ID, 0, 31) . "\n"]],
            'consent id as a number' => [['consent_id' => 12345]],
            'empty consent id' => [['consent_id' => '']],
            'consent id as a list' => [['consent_id' => [self::CONSENT_ID]]],
        ];
    }

    /** @dataProvider badGrantedProvider */
    public function testRejectsGrantedThatIsNotAnIntegerList($rawGranted)
    {
        $raw = '{"action":"save_selection","granted":' . $rawGranted . ',"banner_version":"' . self::VERSION . '"}';

        $this->expectException(InvalidArgumentException::class);
        ScmConsentRecordRequest::parse($raw);
    }

    public function badGrantedProvider()
    {
        return [
            'strings' => ['["3","4"]'],
            'a float' => ['[3.5]'],
            'a float with a zero fraction' => ['[3.0]'],
            'booleans' => ['[true]'],
            'null in the list' => ['[null]'],
            'zero' => ['[0]'],
            'a negative id' => ['[-1]'],
            'above the integer range' => ['[2147483648]'],
            'a nested list' => ['[[1]]'],
            'an object' => ['{"a":1}'],
            'an object with a non-sequential key' => ['{"1":3}'],
            'a plain number' => ['3'],
            'a string' => ['"3,4"'],
            'null' => ['null'],
            'a number in exponent form' => ['[1e2]'],
        ];
    }

    public function testRejectsMoreThan20OrDuplicateKeys()
    {
        $twenty = range(1, 20);
        $this->assertCount(20, ScmConsentRecordRequest::parse(self::body(['granted' => $twenty]))->grantedKeys());

        foreach ([range(1, 21), [3, 3], [1, 2, 1]] as $granted) {
            try {
                ScmConsentRecordRequest::parse(self::body(['granted' => $granted]));
                $this->fail('InvalidArgumentException expected for ' . json_encode($granted));
            } catch (InvalidArgumentException $e) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function testRejectsABodyOver2048Bytes()
    {
        $this->assertSame(2048, ScmConsentRecordRequest::MAX_BODY_BYTES);
        $this->assertSame(20, ScmConsentRecordRequest::MAX_GRANTED);

        $json = self::body();
        $atLimit = $json . str_repeat(' ', 2048 - strlen($json));
        $this->assertSame(2048, strlen($atLimit));
        $this->assertSame('save_selection', ScmConsentRecordRequest::parse($atLimit)->action());

        $this->expectException(InvalidArgumentException::class);
        ScmConsentRecordRequest::parse($atLimit . ' ');
    }

    public function testRejectsADeeplyNestedBody()
    {
        $nested = str_repeat('[', 20) . str_repeat(']', 20);
        $raw = '{"action":"accept_all","granted":' . $nested . ',"banner_version":"' . self::VERSION . '"}';

        $this->expectException(InvalidArgumentException::class);
        ScmConsentRecordRequest::parse($raw);
    }

    // ---- choice_page (fix-consent-gaps-and-cookieless-measurement, design D8) ----
    //
    // The key set is now one of four: action, granted, banner_version, plus optionally consent_id and optionally choice_page.
    // choice_page is a two-value whitelist ('landing' | 'later'); a present key with any other value, type or null is refused,
    // an absent key is accepted (an older script) and choicePage() then returns null.

    public function testTheChoicePageFieldAndItsWhitelistAreContracted()
    {
        $this->assertSame('choice_page', ScmConsentRecordRequest::FIELD_CHOICE_PAGE);
        $this->assertSame(['landing', 'later'], ScmConsentRecordRequest::CHOICE_PAGES);
    }

    /** @dataProvider fourKeySetsProvider */
    public function testParseAcceptsEachOfTheFourKeySets($withConsentId, $withChoicePage)
    {
        $remove = array_merge($withConsentId ? [] : ['consent_id'], $withChoicePage ? [] : ['choice_page']);

        $request = ScmConsentRecordRequest::parse(self::body(['choice_page' => 'later'], $remove));

        $this->assertSame($withConsentId ? self::CONSENT_ID : null, $request->consentId());
        $this->assertSame($withChoicePage ? 'later' : null, $request->choicePage());
        $this->assertSame('save_selection', $request->action());
        $this->assertSame([3, 4], $request->grantedKeys());
        $this->assertSame(self::VERSION, $request->bannerVersion());
    }

    public function fourKeySetsProvider()
    {
        return [
            'consent_id and choice_page' => [true, true],
            'consent_id only' => [true, false],
            'choice_page only' => [false, true],
            'neither' => [false, false],
        ];
    }

    /** @dataProvider choicePageValuesProvider */
    public function testParseReturnsTheChoicePageOfTheWhitelist($value)
    {
        $this->assertSame($value, ScmConsentRecordRequest::parse(self::body(['choice_page' => $value]))->choicePage());
    }

    public function choicePageValuesProvider()
    {
        return ['landing' => ['landing'], 'later' => ['later']];
    }

    public function testAnOlderScriptWithoutChoicePageIsAcceptedAndTheAccessorReturnsNull()
    {
        $this->assertNull(ScmConsentRecordRequest::parse(self::body())->choicePage());
    }

    /** @dataProvider badChoicePageProvider */
    public function testRejectsAChoicePageOutsideTheWhitelist($rawValue)
    {
        $raw = '{"action":"save_selection","granted":[3],"banner_version":"' . self::VERSION . '","choice_page":' . $rawValue . '}';

        $this->expectException(InvalidArgumentException::class);
        ScmConsentRecordRequest::parse($raw);
    }

    public function badChoicePageProvider()
    {
        return [
            'other' => ['"other"'],
            'an empty string' => ['""'],
            'the number 1' => ['1'],
            'the number 0' => ['0'],
            'null' => ['null'],
            'true' => ['true'],
            'false' => ['false'],
            'a list holding a valid value' => ['["landing"]'],
            'an empty list' => ['[]'],
            'an object' => ['{"landing":1}'],
            'upper case' => ['"LANDING"'],
            'capitalised' => ['"Later"'],
            'a leading space' => ['" landing"'],
            'a trailing space' => ['"landing "'],
            'a trailing line feed' => ['"landing\n"'],
            'two values joined' => ['"landing,later"'],
            'a prefix' => ['"land"'],
            'a quote for SQL' => ['"landing\' OR \'1\'=\'1"'],
            'unknown' => ['"unknown"'],
        ];
    }

    public function testChoicePageDoesNotOpenTheDoorToOtherKeys()
    {
        foreach ([['ip' => '192.0.2.1'], ['referrer' => 'https://example.test/'], ['choice_pages' => 'landing'], ['Choice_Page2' => 'later']] as $extra) {
            try {
                ScmConsentRecordRequest::parse(self::body(array_merge(['choice_page' => 'landing'], $extra)));
                $this->fail('InvalidArgumentException expected for ' . json_encode($extra));
            } catch (InvalidArgumentException $e) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function testChoicePageStillNeedsTheThreeRequiredKeys()
    {
        foreach (['action', 'granted', 'banner_version'] as $missing) {
            try {
                ScmConsentRecordRequest::parse(self::body(['choice_page' => 'landing'], [$missing]));
                $this->fail('InvalidArgumentException expected without ' . $missing);
            } catch (InvalidArgumentException $e) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function testTheLargestContractedBodyStaysUnderTheSizeCap()
    {
        $json = self::body(['granted' => range(1, ScmConsentRecordRequest::MAX_GRANTED), 'choice_page' => 'landing']);

        $this->assertLessThanOrEqual(ScmConsentRecordRequest::MAX_BODY_BYTES, strlen($json));
        $this->assertSame('landing', ScmConsentRecordRequest::parse($json)->choicePage());
    }

    /** @dataProvider contentTypeProvider */
    public function testIsJsonContentType($header, $expected)
    {
        $this->assertSame($expected, ScmConsentRecordRequest::isJsonContentType($header));
    }

    public function contentTypeProvider()
    {
        return [
            'plain json' => ['application/json', true],
            'json with charset' => ['application/json; charset=utf-8', true],
            'upper case' => ['APPLICATION/JSON', true],
            'mixed case with charset' => ['Application/Json; Charset=UTF-8', true],
            'text plain' => ['text/plain', false],
            'form' => ['application/x-www-form-urlencoded', false],
            'a longer subtype' => ['application/jsonx', false],
            'a json-like suffix type' => ['application/vnd.api+json', false],
            'multipart' => ['multipart/form-data; boundary=x', false],
            'empty' => ['', false],
            'null' => [null, false],
        ];
    }

    // ---- harden-privacy-and-consent-register D5: the signed wire form <id32>.<tag32> ----

    const SIGNED_ID = '0123456789abcdef0123456789abcdef.fedcba9876543210fedcba9876543210';

    public function testParseAcceptsTheSignedFormAndKeepsItWhole()
    {
        $request = ScmConsentRecordRequest::parse(self::body(['consent_id' => self::SIGNED_ID]));

        $this->assertSame(self::SIGNED_ID, $request->consentId());
    }

    public function testParseStillAcceptsTheLegacyThirtyTwoHexId()
    {
        $this->assertSame(self::CONSENT_ID, ScmConsentRecordRequest::parse(self::body(['consent_id' => self::CONSENT_ID]))->consentId());
    }

    /** @dataProvider badSignedFormProvider */
    public function testParseRejectsMalformedSignedForms($consentId)
    {
        $this->expectException(InvalidArgumentException::class);
        ScmConsentRecordRequest::parse(self::body(['consent_id' => $consentId]));
    }

    public function badSignedFormProvider()
    {
        $tag = 'fedcba9876543210fedcba9876543210';

        return [
            '65 hex characters without a separator' => [self::CONSENT_ID . $tag . '0'],
            '66 characters' => [self::SIGNED_ID . '0'],
            'a long run of hex' => [str_repeat('a', 128)],
            'dash instead of the dot' => [self::CONSENT_ID . '-' . $tag],
            'colon instead of the dot' => [self::CONSENT_ID . ':' . $tag],
            'underscore instead of the dot' => [self::CONSENT_ID . '_' . $tag],
            'upper-case id part' => [strtoupper(self::CONSENT_ID) . '.' . $tag],
            'upper-case tag part' => [self::CONSENT_ID . '.' . strtoupper($tag)],
            'tag too short' => [self::CONSENT_ID . '.' . substr($tag, 0, 31)],
            'tag too long' => [self::CONSENT_ID . '.' . $tag . '0'],
            'empty tag' => [self::CONSENT_ID . '.'],
            'empty id part' => [$tag . '.'],
            'dot first' => ['.' . $tag],
            'two segments after the id' => [self::SIGNED_ID . '.' . $tag],
            'trailing line feed' => [self::SIGNED_ID . "\n"],
            'tag not hex' => [self::CONSENT_ID . '.' . str_repeat('g', 32)],
        ];
    }
}
