<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DefaultUserSeeder extends Seeder
{
    /**
     * Buat atau perbarui 3 akun bawaan resmi berdomain @energyequity.co.id.
     */
    public function run(): void
    {
        $adminName = env('ADMIN_NAME', 'Admin FACENG') ?: 'Admin FACENG';
        $adminEmail = env('ADMIN_EMAIL', 'admin.faceng@energyequity.co.id') ?: 'admin.faceng@energyequity.co.id';
        $adminPassword = env('ADMIN_PASSWORD', 'AdminFaceng#2026') ?: 'AdminFaceng#2026';

        $defaultUsers = [
            [
                'name' => $adminName,
                'email' => $adminEmail,
                'job_title' => 'System Administrator',
                'role' => 'admin',
                'status' => 'approved',
                'is_active' => true,
                'password' => Hash::make($adminPassword),
            ],
            [
                'name' => 'Project Control FACENG',
                'email' => 'projectcontrol.faceng@energyequity.co.id',
                'job_title' => 'Project Control Engineer',
                'role' => 'project_control',
                'status' => 'approved',
                'is_active' => true,
                'password' => Hash::make('ProjectControl#2026'),
            ],
            [
                'name' => 'Viewer FACENG',
                'email' => 'viewer.faceng@energyequity.co.id',
                'job_title' => 'Project Viewer',
                'role' => 'viewer',
                'status' => 'approved',
                'is_active' => true,
                'password' => Hash::make('ViewerFaceng#2026'),
            ],
        ];

        $adminId = null;
        foreach ($defaultUsers as $userData) {
            $user = User::updateOrCreate(
                ['email' => $userData['email']],
                $userData
            );
            if ($userData['role'] === 'admin') {
                $adminId = $user->id;
            }
        }

        // Bersihkan sisa akun demo lama jika masih ada di database secara aman
        $legacyDemoEmails = [
            'admin.faceng@example.com',
            'control.faceng@example.com',
            'viewer.faceng@example.com',
            'control.faceng@energyequity.co.id',
        ];

        $legacyUsers = User::whereIn('email', $legacyDemoEmails)->get();
        foreach ($legacyUsers as $legacyUser) {
            DB::table('project_attachments')
                ->where('uploaded_by', $legacyUser->id)
                ->update(['uploaded_by' => $adminId]);

            DB::table('personal_access_tokens')
                ->where('tokenable_type', User::class)
                ->where('tokenable_id', $legacyUser->id)
                ->delete();

            $legacyUser->delete();
        }
    }
}
