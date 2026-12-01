<?php
/**
 * OpenSpec change add-consent-records, design.md C2 "ScmBannerFingerprint" and C11.
 * Pure PHP 7.1, static only. The literal canonical string is the one given in C2.
 */
use PHPUnit\Framework\TestCase;

final class ScmBannerFingerprintTest extends TestCase
{
    private static function texts()
    {
        return ['TITLE' => 'T', 'BTN_ACCEPT' => 'A'];
    }

    private static function categories()
    {
        return [
            ['id' => 1, 'required' => true, 'name' => 'N', 'description' => 'D'],
            ['id' => 3, 'required' => false, 'name' => 'Analytics', 'description' => 'Counts visits'],
        ];
    }

    public function testCanonicalJsonHasTheContractedShapeAndFieldOrder()
    {
        $json = ScmBannerFingerprint::canonicalJson(
            ['TITLE' => 'T', 'BTN_ACCEPT' => 'A'],
            [['id' => 1, 'required' => true, 'name' => 'N', 'description' => 'D']]
        );

        $this->assertSame(
            '{"texts":{"BTN_ACCEPT":"A","TITLE":"T"},"categories":[{"id":1,"required":true,"name":"N","description":"D"}]}',
            $json
        );
    }

    public function testCanonicalJsonSortsCategoriesByIdAndFixesTheFieldOrder()
    {
        $json = ScmBannerFingerprint::canonicalJson(
            [],
            [
                ['description' => 'D3', 'name' => 'N3', 'required' => false, 'id' => 3],
                ['description' => 'D1', 'name' => 'N1', 'required' => true, 'id' => 1],
            ]
        );

        $this->assertSame(
            '{"texts":[],"categories":['
            . '{"id":1,"required":true,"name":"N1","description":"D1"},'
            . '{"id":3,"required":false,"name":"N3","description":"D3"}]}',
            $json
        );
    }

    public function testCanonicalJsonTurnsNonStringTextsIntoEmptyStrings()
    {
        $json = ScmBannerFingerprint::canonicalJson(['A' => null, 'B' => 5, 'C' => ['x'], 'D' => 'ok'], []);

        $this->assertStringContainsString('"texts":{"A":"","B":"","C":"","D":"ok"}', $json);
    }

    public function testCanonicalJsonKeepsUnicodeAndSlashesUnescaped()
    {
        $json = ScmBannerFingerprint::canonicalJson(['TITLE' => 'Zażółć/gęślą'], []);

        $this->assertStringContainsString('"TITLE":"Zażółć/gęślą"', $json);
    }

    public function testIsStableWhateverTheInputOrder()
    {
        $reversedTexts = array_reverse(self::texts(), true);
        $reversedCategories = array_reverse(self::categories());

        $this->assertSame(
            ScmBannerFingerprint::of(self::texts(), self::categories()),
            ScmBannerFingerprint::of($reversedTexts, $reversedCategories)
        );
        $this->assertSame(
            ScmBannerFingerprint::canonicalJson(self::texts(), self::categories()),
            ScmBannerFingerprint::canonicalJson($reversedTexts, $reversedCategories)
        );
    }

    public function testIsSixteenLowercaseHexOfTheSha256()
    {
        $fingerprint = ScmBannerFingerprint::of(self::texts(), self::categories());
        $canonical = ScmBannerFingerprint::canonicalJson(self::texts(), self::categories());

        $this->assertSame(16, ScmBannerFingerprint::LENGTH);
        $this->assertMatchesRegularExpression('/^[0-9a-f]{16}\z/', $fingerprint);
        $this->assertSame(substr(hash('sha256', $canonical), 0, 16), $fingerprint);
    }

    /** @dataProvider editProvider */
    public function testChangesOnAnyTextOrCategoryEdit(array $texts, array $categories)
    {
        $this->assertNotSame(
            ScmBannerFingerprint::of(self::texts(), self::categories()),
            ScmBannerFingerprint::of($texts, $categories)
        );
    }

    public function editProvider()
    {
        $categories = self::categories();
        $renamed = $categories;
        $renamed[1]['name'] = 'Analytics 2';
        $redescribed = $categories;
        $redescribed[1]['description'] = 'Counts visits and more';
        $requiredFlipped = $categories;
        $requiredFlipped[1]['required'] = true;
        $added = array_merge($categories, [['id' => 4, 'required' => false, 'name' => 'Ads', 'description' => '']]);
        $removed = [$categories[0]];

        return [
            'a text changed' => [['TITLE' => 'T2', 'BTN_ACCEPT' => 'A'], $categories],
            'a text added' => [array_merge(self::texts(), ['BTN_REJECT' => 'R']), $categories],
            'a text removed' => [['TITLE' => 'T'], $categories],
            'a category name changed' => [self::texts(), $renamed],
            'a category description changed' => [self::texts(), $redescribed],
            'the required flag changed' => [self::texts(), $requiredFlipped],
            'a category added' => [self::texts(), $added],
            'a category removed' => [self::texts(), $removed],
        ];
    }

    public function testCanonicalJsonThrowsOnInvalidUtf8()
    {
        $this->expectException(RuntimeException::class);
        ScmBannerFingerprint::canonicalJson(['TITLE' => "bad �1 bytes"], []);
    }

    public function testOfThrowsOnInvalidUtf8()
    {
        $this->expectException(RuntimeException::class);
        ScmBannerFingerprint::of([], [['id' => 1, 'required' => true, 'name' => "�(", 'description' => '']]);
    }
}
