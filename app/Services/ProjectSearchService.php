<?php

namespace App\Services;

use App\Models\NextWeekPlan;
use App\Models\Project;
use App\Models\ProjectSchedule;
use App\Models\WbsCategory;
use App\Models\WeeklyActivity;
use Illuminate\Database\Eloquent\Builder;

class ProjectSearchService
{
    /**
     * Split query string into clean, unique lowercase keywords (multi-keyword AND search).
     *
     * @return string[]
     */
    public function parseKeywords(?string $query): array
    {
        if ($query === null) {
            return [];
        }

        $trimmed = trim(preg_replace('/\s+/', ' ', $query));
        if ($trimmed === '') {
            return [];
        }

        $parts = preg_split('/\s+/', $trimmed) ?: [];
        $parts = array_values(array_unique(array_filter($parts, fn ($k) => $k !== '')));

        return array_slice($parts, 0, 8);
    }

    /**
     * Escape LIKE special characters safely for parameterized bindings.
     */
    protected function toLikePattern(string $keyword): string
    {
        $escaped = addcslashes($keyword, '%_\\');
        return '%' . $escaped . '%';
    }

    /**
     * Apply multi-keyword AND filter across specified columns of an Eloquent query.
     */
    public function applyKeywordFilter(Builder $query, array $keywords, array $columns, ?string $projectRelation = null): Builder
    {
        foreach ($keywords as $kw) {
            $pattern = $this->toLikePattern($kw);
            $query->where(function (Builder $sub) use ($columns, $pattern, $projectRelation) {
                foreach ($columns as $idx => $col) {
                    if ($idx === 0) {
                        $sub->where($col, 'like', $pattern);
                    } else {
                        $sub->orWhere($col, 'like', $pattern);
                    }
                }

                if ($projectRelation) {
                    $sub->orWhereHas($projectRelation, function (Builder $pq) use ($pattern) {
                        $pq->where('project_name', 'like', $pattern)
                           ->orWhere('project_code', 'like', $pattern);
                    });
                }
            });
        }

        return $query;
    }

    /**
     * Instant Live Search across Projects, This Week Plan, Next Week Plan, Schedules, and WBS.
     */
    public function liveSearch(string $rawQuery, int $limit = 6): array
    {
        $keywords = $this->parseKeywords($rawQuery);
        if (empty($keywords)) {
            return [
                'query' => '',
                'keywords' => [],
                'total_count' => 0,
                'groups' => [
                    'projects' => [],
                    'this_week_plans' => [],
                    'next_week_plans' => [],
                    'schedules' => [],
                    'wbs_items' => [],
                ],
            ];
        }

        // 1. Projects
        $projectsQuery = Project::query();
        $this->applyKeywordFilter($projectsQuery, $keywords, [
            'project_name', 'project_code', 'location', 'contractor_name', 'status', 'current_week',
        ]);
        $projects = $projectsQuery->orderBy('id', 'asc')
            ->limit($limit)
            ->get(['id', 'project_code', 'project_name', 'location', 'contractor_name', 'status', 'current_week', 'plan_cumulative', 'actual_cumulative'])
            ->map(fn ($p) => [
                'id' => $p->id,
                'project_id' => $p->id,
                'project_code' => $p->project_code,
                'project_name' => $p->project_name,
                'contractor_name' => $p->contractor_name,
                'status' => $p->status,
                'current_week' => $p->current_week,
                'actual_cumulative' => (float) $p->actual_cumulative,
                'section_key' => 'overview',
            ]);

        // 2. This Week Plan (weekly_activities)
        $thisWeekQuery = WeeklyActivity::with('project:id,project_name,project_code')
            ->where('activity_type', 'this_week_actual');
        $this->applyKeywordFilter($thisWeekQuery, $keywords, [
            'description', 'discipline', 'week_label',
        ], 'project');
        $thisWeekPlans = $thisWeekQuery->orderBy('id', 'desc')
            ->limit($limit)
            ->get()
            ->map(fn ($w) => [
                'id' => $w->id,
                'project_id' => $w->project_id,
                'project_name' => $w->project?->project_name,
                'project_code' => $w->project?->project_code,
                'week_label' => $w->week_label,
                'discipline' => $w->discipline,
                'description' => $w->description,
                'section_key' => 'thisweek',
            ]);

        // 3. Next Week Plan (next_week_plans)
        $nextWeekQuery = NextWeekPlan::with('project:id,project_name,project_code');
        $this->applyKeywordFilter($nextWeekQuery, $keywords, [
            'task_description', 'pic', 'week',
        ], 'project');
        $nextWeekPlans = $nextWeekQuery->orderBy('id', 'desc')
            ->limit($limit)
            ->get()
            ->map(fn ($n) => [
                'id' => $n->id,
                'project_id' => $n->project_id,
                'project_name' => $n->project?->project_name,
                'project_code' => $n->project?->project_code,
                'week' => $n->week,
                'task_description' => $n->task_description,
                'pic' => $n->pic,
                'target_date' => $n->target_date ? $n->target_date->format('Y-m-d') : null,
                'is_completed' => (bool) $n->is_completed,
                'section_key' => 'nextweek',
            ]);

        // 4. Schedules (project_schedules)
        $schedulesQuery = ProjectSchedule::with('project:id,project_name,project_code');
        $this->applyKeywordFilter($schedulesQuery, $keywords, [
            'task_name',
        ], 'project');
        $schedules = $schedulesQuery->orderBy('id', 'asc')
            ->limit($limit)
            ->get()
            ->map(fn ($s) => [
                'id' => $s->id,
                'project_id' => $s->project_id,
                'project_name' => $s->project?->project_name,
                'project_code' => $s->project?->project_code,
                'task_name' => $s->task_name,
                'weight' => (float) $s->weight,
                'start_date' => $s->start_date ? $s->start_date->format('Y-m-d') : null,
                'finish_date' => $s->finish_date ? $s->finish_date->format('Y-m-d') : null,
                'section_key' => 'scurve',
            ]);

        // 5. WBS Categories (wbs_categories)
        $wbsQuery = WbsCategory::with('project:id,project_name,project_code');
        $this->applyKeywordFilter($wbsQuery, $keywords, [
            'code', 'name', 'week_label',
        ], 'project');
        $wbsItems = $wbsQuery->orderBy('sort_order', 'asc')
            ->limit($limit)
            ->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'project_id' => $c->project_id,
                'project_name' => $c->project?->project_name,
                'project_code' => $c->project?->project_code,
                'week_label' => $c->week_label,
                'code' => $c->code,
                'name' => $c->name,
                'cum_actual' => (float) $c->cum_actual,
                'section_key' => 'summary',
            ]);

        $totalCount = $projects->count()
            + $thisWeekPlans->count()
            + $nextWeekPlans->count()
            + $schedules->count()
            + $wbsItems->count();

        return [
            'query' => trim($rawQuery),
            'keywords' => $keywords,
            'total_count' => $totalCount,
            'groups' => [
                'projects' => $projects->values(),
                'this_week_plans' => $thisWeekPlans->values(),
                'next_week_plans' => $nextWeekPlans->values(),
                'schedules' => $schedules->values(),
                'wbs_items' => $wbsItems->values(),
            ],
        ];
    }
}
