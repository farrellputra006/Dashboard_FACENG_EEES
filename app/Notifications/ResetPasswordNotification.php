<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ResetPasswordNotification extends Notification
{
    use Queueable;

    public string $token;

    public function __construct(string $token)
    {
        $this->token = $token;
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $email = method_exists($notifiable, 'getEmailForPasswordReset')
            ? $notifiable->getEmailForPasswordReset()
            : ($notifiable->email ?? '');

        $resetUrl = url('/reset-password/' . $this->token . '?email=' . urlencode((string) $email));
        $expireMinutes = (int) config('auth.passwords.' . config('auth.defaults.passwords', 'users') . '.expire', 60);

        return (new MailMessage)
            ->subject('Reset Password - Dashboard FACENG')
            ->greeting('Halo ' . ($notifiable->name ?? 'Pengguna') . ',')
            ->line('Kami menerima permintaan untuk mereset password akun Dashboard FACENG Anda.')
            ->action('Reset Password', $resetUrl)
            ->line("Link reset password ini hanya berlaku selama {$expireMinutes} menit.")
            ->line('Jika Anda tidak merasa melakukan permintaan reset password, silakan abaikan email ini. Password akun Anda tidak akan berubah.')
            ->salutation("Salam,\nTim Dashboard FACENG");
    }
}
