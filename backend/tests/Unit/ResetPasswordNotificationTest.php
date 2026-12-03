<?php

namespace Tests\Unit;

use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use Tests\TestCase;

class ResetPasswordNotificationTest extends TestCase
{
    public function test_reset_link_uses_the_configured_frontend_url(): void
    {
        config(['app.frontend_url' => 'https://fixing.sfcibank.com/']);

        $notification = new ResetPasswordNotification('token-value');
        $mail = $notification->toMail(new User(['email' => 'user+test@example.test']));

        $this->assertSame(
            'https://fixing.sfcibank.com/reset-password?token=token-value&email=user%2Btest%40example.test',
            $mail->actionUrl,
        );
    }
}
