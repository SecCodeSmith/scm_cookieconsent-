<?php
/**
 * OpenSpec change fix-consent-gaps-and-cookieless-measurement, design.md L28. ScmCookielessNotice::applyTo() is the
 * pure placement of the cookieless sentence, so it is testable without PrestaShop:
 *
 *  - every category whose gtm_event contains ad_storage gets the sentence, appended after one space;
 *  - when none does, the first category whose required flag is falsy gets it;
 *  - a required category never gets it;
 *  - a category without a description key gets the sentence as its description.
 *
 * Contract reading: "the first category whose required is falsy" follows the order of the input array; a missing
 * required key counts as falsy; a required category that names ad_storage is skipped as well (required never gets it).
 * The categories come back in their input order and with their keys, other fields untouched.
 */
use PHPUnit\Framework\TestCase;

final class ScmCookielessNoticeTest extends TestCase
{
    const SENTENCE = 'Odmowa nadal wysyła do Google pomiar bez plików cookie.';

    private static function category($id, $gtmEvent, $required, $description = 'Opis.')
    {
        return ['id_category' => $id, 'gtm_event' => $gtmEvent, 'required' => $required, 'description' => $description];
    }

    public function testTheSentenceIsAppendedAfterOneSpaceToTheAdStorageCategory()
    {
        $result = ScmCookielessNotice::applyTo([
            self::category(1, 'security_storage', 1),
            self::category(4, 'ad_storage,ad_user_data,ad_personalization', 0, 'Reklamy.'),
        ], self::SENTENCE);

        $this->assertSame('Reklamy. ' . self::SENTENCE, $result[1]['description']);
        $this->assertSame('Opis.', $result[0]['description']);
    }

    public function testEveryCategoryNamingAdStorageGetsTheSentence()
    {
        $result = ScmCookielessNotice::applyTo([
            self::category(3, 'analytics_storage', 0),
            self::category(4, 'ad_storage', 0, 'A.'),
            self::category(6, 'ad_user_data,ad_storage', 0, 'B.'),
        ], self::SENTENCE);

        $this->assertSame('Opis.', $result[0]['description']);
        $this->assertSame('A. ' . self::SENTENCE, $result[1]['description']);
        $this->assertSame('B. ' . self::SENTENCE, $result[2]['description']);
    }

    public function testWithoutAnAdStorageCategoryTheFirstOptionalCategoryGetsIt()
    {
        $result = ScmCookielessNotice::applyTo([
            self::category(1, 'security_storage', 1),
            self::category(2, 'functionality_storage', 0, 'F.'),
            self::category(3, 'analytics_storage', 0, 'G.'),
        ], self::SENTENCE);

        $this->assertSame('Opis.', $result[0]['description']);
        $this->assertSame('F. ' . self::SENTENCE, $result[1]['description']);
        $this->assertSame('G.', $result[2]['description']);
    }

    public function testARequiredCategoryNeverGetsTheSentenceEvenWhenItNamesAdStorage()
    {
        $result = ScmCookielessNotice::applyTo([
            self::category(1, 'ad_storage', 1),
            self::category(2, 'functionality_storage', 0, 'F.'),
        ], self::SENTENCE);

        $this->assertSame('Opis.', $result[0]['description']);
        $this->assertSame('F. ' . self::SENTENCE, $result[1]['description']);
    }

    public function testOnlyRequiredCategoriesLeaveTheInputUnchanged()
    {
        $input = [self::category(1, 'security_storage', 1), self::category(2, 'ad_storage', true)];

        $this->assertSame($input, ScmCookielessNotice::applyTo($input, self::SENTENCE));
    }

    public function testAnEmptyListStaysEmpty()
    {
        $this->assertSame([], ScmCookielessNotice::applyTo([], self::SENTENCE));
    }

    /** @dataProvider falsyRequiredProvider */
    public function testAFalsyRequiredValueMakesTheCategoryOptional($required)
    {
        $result = ScmCookielessNotice::applyTo([self::category(2, 'functionality_storage', $required, 'F.')], self::SENTENCE);

        $this->assertSame('F. ' . self::SENTENCE, $result[0]['description']);
    }

    public function falsyRequiredProvider()
    {
        return ['int zero' => [0], 'string zero' => ['0'], 'false' => [false], 'null' => [null]];
    }

    public function testACategoryWithoutADescriptionKeyGetsTheSentenceAsDescription()
    {
        $result = ScmCookielessNotice::applyTo([['id_category' => 4, 'gtm_event' => 'ad_storage', 'required' => 0]], self::SENTENCE);

        $this->assertSame(self::SENTENCE, $result[0]['description']);
    }

    public function testAnEmptyDescriptionGetsTheSentenceWithoutALeadingSpace()
    {
        $result = ScmCookielessNotice::applyTo([self::category(4, 'ad_storage', 0, '')], self::SENTENCE);

        $this->assertSame(self::SENTENCE, $result[0]['description']);
    }

    public function testKeysAndOtherFieldsSurvive()
    {
        $input = ['a' => self::category(4, 'ad_storage', 0, 'R.')];

        $result = ScmCookielessNotice::applyTo($input, self::SENTENCE);

        $this->assertSame(['a'], array_keys($result));
        $this->assertSame(4, $result['a']['id_category']);
        $this->assertSame('ad_storage', $result['a']['gtm_event']);
    }

    public function testTheInputArrayIsNotModified()
    {
        $input = [self::category(4, 'ad_storage', 0, 'R.')];
        $copy = $input;

        ScmCookielessNotice::applyTo($input, self::SENTENCE);

        $this->assertSame($copy, $input);
    }
}
