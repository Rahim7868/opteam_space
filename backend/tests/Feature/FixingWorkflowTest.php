<?php

namespace Tests\Feature;

use App\Models\Fixing;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FixingWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_agent_creates_pending_fixing_for_the_authenticated_user(): void
    {
        $agent = $this->createUser('Agent', ['creer_fixing']);
        Sanctum::actingAs($agent);

        $this->postJson('/api/fixings', [
            'date_fixing' => '2026-05-29',
            'devise' => 'EUR',
            'cours' => 10.84,
        ])->assertCreated()
            ->assertJsonPath('data.statut', 'en_attente')
            ->assertJsonPath('data.createur.id', $agent->id);
    }

    public function test_admin_can_approve_and_reject_pending_fixings(): void
    {
        $agent = $this->createUser('Agent');
        $admin = $this->createUser('Admin', ['valider_fixing', 'rejeter_fixing']);
        $toApprove = $this->createFixing($agent, 'EUR', '2026-05-29', 10.84);
        $toReject = $this->createFixing($agent, 'USD', '2026-05-29', 9.97);

        Sanctum::actingAs($admin);

        $this->postJson("/api/fixings/{$toApprove->id}/valider")
            ->assertOk()
            ->assertJsonPath('fixing.statut', 'valide');

        $this->postJson("/api/fixings/{$toReject->id}/rejeter", [
            'commentaire' => 'Cours incorrect',
        ])->assertOk()
            ->assertJsonPath('fixing.statut', 'rejete')
            ->assertJsonPath('fixing.commentaire', 'Cours incorrect');
    }

    public function test_fixing_variation_uses_the_previous_fixing_for_the_same_currency(): void
    {
        $agent = $this->createUser('Agent');
        $admin = $this->createUser('Admin', ['consulter_fixing']);

        $this->createFixing($agent, 'USD', '2026-06-01', 8650);
        $increase = $this->createFixing($agent, 'USD', '2026-06-02', 8720);
        $decrease = $this->createFixing($agent, 'USD', '2026-06-03', 8600);
        $this->createFixing($agent, 'EUR', '2026-06-02', 9000);

        Sanctum::actingAs($admin);

        $fixings = collect($this->getJson('/api/fixings')
            ->assertOk()
            ->json('data'))
            ->keyBy('id');

        $this->assertEquals(70, $fixings[$increase->id]['variation']);
        $this->assertEquals(-120, $fixings[$decrease->id]['variation']);
    }

    private function createUser(string $roleName, array $permissionNames = []): User
    {
        $role = Role::create(['libelle' => $roleName]);
        $permissions = collect($permissionNames)
            ->map(fn (string $libelle) => Permission::firstOrCreate(['libelle' => $libelle]));
        $role->permissions()->sync($permissions->pluck('id')->all());

        return User::create([
            'nom' => $roleName,
            'email' => strtolower($roleName) . '-' . uniqid() . '@opteam.test',
            'password' => 'password',
            'role_id' => $role->id,
            'is_active' => true,
            'must_change_password' => false,
        ]);
    }

    private function createFixing(User $creator, string $currency, string $date, float $rate): Fixing
    {
        return Fixing::create([
            'date_fixing' => $date,
            'devise' => $currency,
            'cours' => $rate,
            'created_by' => $creator->id,
        ]);
    }
}
