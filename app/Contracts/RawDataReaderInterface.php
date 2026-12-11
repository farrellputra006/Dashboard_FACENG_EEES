<?php

namespace App\Contracts;

interface RawDataReaderInterface
{
    /**
     * Read raw data from a file path and return normalized tabular structure.
     *
     * Expected return structure:
     * [
     *     'headers' => string[],
     *     'header_row_index' => int,
     *     'rows' => array<int, array{row_number: int, cells: array<int, mixed>}>,
     *     'meta' => array<string, mixed>,
     * ]
     */
    public function read(string $filePath): array;
}
