<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('wbs_categories', function (Blueprint $table) {
            if (!Schema::hasColumn('wbs_categories', 'level')) {
                $table->tinyInteger('level')->default(1)->after('code');
            }
            if (!Schema::hasColumn('wbs_categories', 'parent_id')) {
                $table->unsignedBigInteger('parent_id')->nullable()->after('level');
                $table->index('parent_id');
            }
            if (!Schema::hasColumn('wbs_categories', 'individual_progress')) {
                $table->decimal('individual_progress', 6, 2)->default(0)->after('variance');
            }
            if (!Schema::hasColumn('wbs_categories', 'report_date')) {
                $table->date('report_date')->nullable()->after('individual_progress');
            }
            if (!Schema::hasColumn('wbs_categories', 'remarks')) {
                $table->text('remarks')->nullable()->after('report_date');
            }
        });
    }

    public function down(): void
    {
        Schema::table('wbs_categories', function (Blueprint $table) {
            $table->dropColumn(['level', 'parent_id', 'individual_progress', 'report_date', 'remarks']);
        });
    }
};
