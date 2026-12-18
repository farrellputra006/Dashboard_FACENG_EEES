<?php

namespace App\Http\Controllers;

use App\Helpers\HtmlSanitizer;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    /**
     * Registrasi akun baru (status default: 'pending', menunggu approval Admin)
     * POST /api/register
     */
    public function register(Request $request): JsonResponse
    {
        if (!$request->has('password_confirmation') && $request->has('confirm_password')) {
            $request->merge(['password_confirmation' => $request->input('confirm_password')]);
        }

        $validator = Validator::make($request->all(), [
            'name' => ['required', 'string', 'max:100'],
            'email' => [
                'required',
                'string',
                'email',
                'max:150',
                'unique:users,email',
                'regex:/^[^@\s]+@energyequity\.co\.id$/i',
            ],
            'role' => ['required', Rule::in(['project_control', 'viewer'])],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'name.required' => 'Nama lengkap wajib diisi.',
            'email.required' => 'Alamat email wajib diisi.',
            'email.email' => 'Format alamat email tidak valid.',
            'email.unique' => 'Alamat email ini sudah terdaftar di sistem.',
            'email.regex' => 'Hanya email kantor dengan domain @energyequity.co.id yang diperbolehkan.',
            'role.required' => 'Pilihan role wajib diisi.',
            'role.in' => 'Role yang dipilih tidak valid. Hanya Project Control atau Viewer yang diperbolehkan saat registrasi.',
            'password.required' => 'Kata sandi wajib diisi.',
            'password.min' => 'Kata sandi minimal harus 8 karakter.',
            'password.confirmed' => 'Konfirmasi kata sandi tidak cocok.',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $cleanName = HtmlSanitizer::cleanPlainText($request->input('name'));
        $role = $request->input('role');
        $jobTitle = $role === 'project_control' ? 'Project Control Engineer' : 'Viewer / Management';

        User::create([
            'name' => $cleanName,
            'email' => strtolower(trim($request->input('email'))),
            'job_title' => $jobTitle,
            'role' => $role,
            'is_active' => true,
            'status' => 'pending',
            'password' => Hash::make($request->input('password')),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Registrasi berhasil! Akun Anda sedang menunggu persetujuan Admin sebelum dapat digunakan.',
        ], 201);
    }

    /**
     * Login autentikasi user (hanya user dengan status 'approved' yang diizinkan)
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', strtolower(trim($credentials['email'])))->first();

        // 1. Verifikasi kecocokan email & password
        if (!$user || !Hash::check($credentials['password'], $user->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Email atau password salah.',
            ], 401);
        }

        // 2. Validasi status approval akun
        if ($user->status === 'pending') {
            return response()->json([
                'success' => false,
                'status' => 'pending',
                'message' => 'Akun Anda masih menunggu persetujuan Admin.',
            ], 403);
        }

        if ($user->status === 'rejected') {
            return response()->json([
                'success' => false,
                'status' => 'rejected',
                'message' => 'Pengajuan akun Anda ditolak oleh Admin. Hubungi administrator untuk informasi lebih lanjut.',
            ], 403);
        }

        if ($user->status !== 'approved' || !$user->is_active) {
            return response()->json([
                'success' => false,
                'message' => 'Akun Anda belum aktif atau belum disetujui Admin.',
            ], 403);
        }

        // 3. Buat Personal Access Token Sanctum
        $token = $user->createToken('dashboard_auth_token')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Login berhasil.',
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'job_title' => $user->job_title,
                'role' => $user->role,
                'status' => $user->status,
            ],
        ]);
    }

    /**
     * Dapatkan informasi user yang sedang terotentikasi
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Tidak terautentikasi.',
            ], 401);
        }

        if ($user->status !== 'approved' || !$user->is_active) {
            if ($user->currentAccessToken()) {
                $user->currentAccessToken()->delete();
            }
            return response()->json([
                'success' => false,
                'message' => 'Sesi dicabut karena akun tidak berstatus approved.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'job_title' => $user->job_title,
                'role' => $user->role,
                'status' => $user->status,
            ],
        ]);
    }

    /**
     * Logout user dan hapus token aktif
     */
    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user && $user->currentAccessToken()) {
            $user->currentAccessToken()->delete();
        }

        return response()->json([
            'success' => true,
            'message' => 'Logout berhasil.',
        ]);
    }

    /**
     * Kirim link reset password ke email user yang berstatus approved.
     * POST /api/forgot-password
     */
    public function sendResetLink(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'email' => [
                'required',
                'string',
                'email',
                'regex:/^[^@\s]+@energyequity\.co\.id$/i',
            ],
        ], [
            'email.required' => 'Alamat email wajib diisi.',
            'email.email' => 'Format alamat email tidak valid.',
            'email.regex' => 'Hanya email kantor dengan domain @energyequity.co.id yang diperbolehkan.',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $email = trim((string) $request->input('email'));
        $user = User::where('email', $email)->first();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Email tersebut tidak terdaftar di sistem Dashboard FACENG.',
            ], 422);
        }

        if ($user->status === 'pending') {
            return response()->json([
                'success' => false,
                'message' => 'Akun Anda masih menunggu persetujuan Admin sehingga belum dapat melakukan reset password.',
            ], 403);
        }

        if ($user->status === 'rejected') {
            return response()->json([
                'success' => false,
                'message' => 'Pengajuan akun Anda ditolak oleh Admin. Hubungi administrator untuk informasi lebih lanjut.',
            ], 403);
        }

        if ($user->status !== 'approved') {
            return response()->json([
                'success' => false,
                'message' => 'Akun Anda belum disetujui Admin.',
            ], 403);
        }

        try {
            $status = Password::sendResetLink(['email' => $email]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Gagal mengirim email reset password. Periksa konfigurasi SMTP atau hubungi Admin untuk reset manual.',
            ], 500);
        }

        if ($status === Password::RESET_LINK_SENT) {
            return response()->json([
                'success' => true,
                'message' => 'Link reset password telah dikirim ke email Anda. Silakan periksa kotak masuk atau folder spam.',
            ], 200);
        }

        if ($status === Password::RESET_THROTTLED) {
            return response()->json([
                'success' => false,
                'message' => 'Terlalu banyak permintaan reset password. Silakan tunggu 1 menit sebelum mencoba lagi.',
            ], 429);
        }

        return response()->json([
            'success' => false,
            'message' => 'Gagal mengirim link reset password. Silakan coba lagi atau hubungi Admin.',
        ], 422);
    }

    /**
     * Proses simpan password baru menggunakan token reset password.
     * POST /api/reset-password
     */
    public function resetPassword(Request $request): JsonResponse
    {
        if (!$request->has('password_confirmation') && $request->has('confirm_password')) {
            $request->merge(['password_confirmation' => $request->input('confirm_password')]);
        }

        $validator = Validator::make($request->all(), [
            'token' => ['required', 'string'],
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'token.required' => 'Token reset password tidak ditemukan.',
            'email.required' => 'Alamat email wajib diisi.',
            'email.email' => 'Format alamat email tidak valid.',
            'password.required' => 'Password baru wajib diisi.',
            'password.min' => 'Password baru minimal harus 8 karakter.',
            'password.confirmed' => 'Konfirmasi password baru tidak cocok.',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $email = trim((string) $request->input('email'));
        $user = User::where('email', $email)->first();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Email tidak ditemukan di sistem.',
            ], 422);
        }

        if ($user->status !== 'approved') {
            return response()->json([
                'success' => false,
                'message' => 'Akun Anda belum disetujui Admin sehingga tidak dapat mereset password.',
            ], 403);
        }

        $status = Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function (User $user, string $password) {
                $user->forceFill([
                    'password' => Hash::make($password),
                    'remember_token' => Str::random(60),
                ])->save();

                $user->tokens()->delete();
                event(new PasswordReset($user));
            }
        );

        if ($status === Password::PASSWORD_RESET) {
            return response()->json([
                'success' => true,
                'message' => 'Password berhasil diperbarui. Silakan login dengan password baru Anda.',
            ], 200);
        }

        if ($status === Password::INVALID_TOKEN) {
            return response()->json([
                'success' => false,
                'message' => 'Token reset password tidak valid atau sudah kedaluwarsa (melebihi 60 menit).',
            ], 422);
        }

        return response()->json([
            'success' => false,
            'message' => 'Gagal memperbarui password. Silakan ulangi permintaan reset password.',
        ], 422);
    }
}
