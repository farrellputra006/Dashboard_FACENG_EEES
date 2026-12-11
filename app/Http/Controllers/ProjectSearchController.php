<?php

namespace App\Http\Controllers;

use App\Services\ProjectSearchService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProjectSearchController extends Controller
{
    public function __construct(protected ProjectSearchService $searchService)
    {
    }

    /**
     * Live Search Endpoint
     * GET /api/search-projects?q=...
     */
    public function live(Request $request): JsonResponse
    {
        $query = (string) ($request->query('q') ?? $request->query('search') ?? '');
        $limit = min(10, max(1, (int) $request->query('limit', 6)));

        $results = $this->searchService->liveSearch($query, $limit);

        return response()->json([
            'success' => true,
            ...$results,
        ], 200);
    }
}
