<?php

namespace Tests\Feature;

use App\Models\Agence;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminBootstrapTest extends TestCase
{
    use RefreshDatabase;

    public function test_database_seeder_creates_only_permissions_and_the_admin_role(): void
    {
        $this->seed();

        $adminRole = Role::where('libelle', 'Admin')->firstOrFail();

        $this->assertSame(1, Role::count());
        $this->assertGreaterThan(0, Permission::count());
        $this->assertSame(Permission::count(), $adminRole->permissions()->count());
        $this->assertSame(0, User::count());
        $this->assertSame(0, Agence::count());
    }

    public function test_command_creates_an_admin_that_must_change_its_password(): void
    {
        $this->seed();

        $this->artisan('admin:create')
            ->expectsQuestion('Nom complet', 'Admin de test')
            ->expectsQuestion('Adresse email', 'admin-bootstrap@opteam.test')
            ->expectsQuestion('Mot de passe temporaire (12 caractères minimum)', 'temporary-password-123')
            ->expectsQuestion('Confirmer le mot de passe', 'temporary-password-123')
            ->assertExitCode(0);

        $admin = User::where('email', 'admin-bootstrap@opteam.test')->firstOrFail();

        $this->assertTrue($admin->isAdmin());
        $this->assertTrue($admin->must_change_password);
        $this->assertTrue($admin->is_active);
        $this->assertTrue(password_verify('temporary-password-123', $admin->password));
    }

    public function test_command_refuses_to_create_a_second_admin(): void
    {
        $this->seed();
        $role = Role::where('libelle', 'Admin')->firstOrFail();
        User::create([
            'nom' => 'Existing Admin',
            'email' => 'existing-admin@opteam.test',
            'password' => 'temporary-password',
            'role_id' => $role->id,
        ]);

        $this->artisan('admin:create')
            ->expectsOutputToContain('Un compte Admin existe déjà')
            ->assertExitCode(1);

        $this->assertSame(1, User::count());
    }
}
