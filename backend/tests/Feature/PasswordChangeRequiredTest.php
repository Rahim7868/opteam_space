<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PasswordChangeRequiredTest extends TestCase
{
    use RefreshDatabase;

    public function test_temporary_password_user_is_blocked_until_changing_password(): void
    {
        $role = Role::create(['libelle' => 'Agent']);
        User::create([
            'nom' => 'Nouvel utilisateur',
            'email' => 'first-login@opteam.test',
            'password' => '00000000',
            'role_id' => $role->id,
            'must_change_password' => true,
        ]);
        $login = $this->postJson('/api/auth/login', [
            'email' => 'first-login@opteam.test',
            'password' => '00000000',
        ])->assertOk()
            ->assertJsonPath('must_change_password', true);

        $this->withToken($login->json('token'));
        $this->getJson('/api/auth/me')->assertOk();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/fixings')
            ->assertForbidden()
            ->assertJsonPath('error_code', 'PASSWORD_CHANGE_REQUIRED');
        $this->putJson('/api/profile/password', [])
            ->assertForbidden()
            ->assertJsonPath('error_code', 'PASSWORD_CHANGE_REQUIRED');
        $this->app['auth']->forgetGuards();

        $this->postJson('/api/auth/change-password', [
            'new_password' => 'new-secure-password',
            'new_password_confirmation' => 'new-secure-password',
        ])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->assertFalse(User::where('email', 'first-login@opteam.test')->firstOrFail()->must_change_password);
        $this->getJson('/api/fixings')->assertOk();
    }

    public function test_temporary_password_user_can_log_out(): void
    {
        $user = User::create([
            'nom' => 'Nouvel utilisateur',
            'email' => 'first-login-logout@opteam.test',
            'password' => '00000000',
            'must_change_password' => true,
        ]);
        $token = $user->createToken('first-login-test')->plainTextToken;

        $this->withToken($token)
            ->postJson('/api/auth/logout')
            ->assertOk();

        $this->app['auth']->forgetGuards();

        $this->withToken($token)
            ->getJson('/api/auth/me')
            ->assertUnauthorized();
    }
}
