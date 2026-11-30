<?php
/**
 * scm_cookieconsent — a posted on/off switch of the settings form
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmBinaryFlag
{
    /**
     * @param mixed $value the posted value
     *
     * @return int 0 or 1
     *
     * @throws InvalidArgumentException unless the value is exactly the string '0' or '1'
     */
    public static function fromPosted($value)
    {
        if ($value === '0') {
            return 0;
        }
        if ($value === '1') {
            return 1;
        }

        throw new InvalidArgumentException('A switch must be posted as 0 or 1.');
    }
}
