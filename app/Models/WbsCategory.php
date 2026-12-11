<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WbsCategory extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'level' => 'integer',
        'parent_id' => 'integer',
        'weight_factor' => 'decimal:2',
        'prev_week_plan' => 'decimal:2',
        'prev_week_actual' => 'decimal:2',
        'this_week_plan' => 'decimal:2',
        'this_week_actual' => 'decimal:2',
        'cum_plan' => 'decimal:2',
        'cum_actual' => 'decimal:2',
        'variance' => 'decimal:2',
        'individual_progress' => 'decimal:2',
        'report_date' => 'date:Y-m-d',
        'sort_order' => 'integer',
    ];

    public function parent(): BelongsTo
    {
        return $this->belongsTo(WbsCategory::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(WbsCategory::class, 'parent_id')->orderBy('sort_order', 'asc');
    }

    /**
     * Relasi kembali ke Project
     */
    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    /**
     * Relasi ke paket pekerjaan subcontractor
     */
    public function subcontractorPackages(): HasMany
    {
        return $this->hasMany(SubcontractorPackage::class);
    }
}
