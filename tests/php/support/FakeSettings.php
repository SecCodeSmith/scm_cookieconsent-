<?php
/**
 * Test double for ScmSettings: an in-memory name => value map that logs every write in order.
 */
final class FakeSettings implements ScmSettings
{
    /** @var string[] */
    public $values;
    /** @var array[] list of [name, value] in write order */
    public $writes = [];
    /** @var bool when true, set() throws like a failed write */
    public $failOnSet = false;

    public function __construct(array $values = [])
    {
        $this->values = $values;
    }

    public function get($name)
    {
        return isset($this->values[$name]) ? (string) $this->values[$name] : '';
    }

    public function set($name, $value)
    {
        if ($this->failOnSet) {
            throw new RuntimeException('settings write failed');
        }
        $this->writes[] = [$name, $value];
        $this->values[$name] = (string) $value;
    }
}
