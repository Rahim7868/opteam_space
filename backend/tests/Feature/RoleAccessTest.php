<?php

namespace Tests\Feature;

use App\Models\Agence;
use App\Models\Departement;
use App\Models\Direction;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Service;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RoleAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_agent_cannot_create_another_actor(): void
    {
        [$role, $agency, $direction, $department, $service] = $this->createOrganization();
        $agent = User::create([
            'nom' => 'Agent',
            'email' => 'agent@opteam.test',
            'password' => 'password',
            'role_id' => $role->id,
            'must_change_password' => false,
        ]);
        Sanctum::actingAs($agent);

        $this->postJson('/api/users', $this->userPayload($role, $agency, $direction, $department, $service))
            ->assertForbidden();
    }

    public function test_admin_with_create_permission_can_create_an_actor(): void
    {
        [$agentRole, $agency, $direction, $department, $service] = $this->createOrganization();
        $adminRole = Role::create(['libelle' => 'Admin']);
        $permission = Permission::create(['libelle' => 'creer_acteurs']);
        $adminRole->permissions()->attach($permission);

        $admin = User::create([
            'nom' => 'Administrateur',
            'email' => 'admin@opteam.test',
            'password' => 'password',
            'role_id' => $adminRole->id,
            'must_change_password' => false,
        ]);
        Sanctum::actingAs($admin);

        $this->postJson('/api/users', $this->userPayload($agentRole, $agency, $direction, $department, $service))
            ->assertCreated()
            ->assertJsonPath('data.nom', 'Nouvel agent')
            ->assertJsonPath('data.must_change_password', true);
    }

    private function createOrganization(): array
    {
        $agency = Agence::create(['libelle' => 'Agence de test']);
        $direction = Direction::create([
            'agence_id' => $agency->id,
            'libelle' => 'Direction de test',
        ]);
        $department = Departement::create([
            'direction_id' => $direction->id,
            'libelle' => 'Département de test',
        ]);
        $service = Service::create([
            'departement_id' => $department->id,
            'libelle' => 'Service de test',
        ]);
        $role = Role::create(['libelle' => 'Agent']);

        return [$role, $agency, $direction, $department, $service];
    }

    private function userPayload(
        Role $role,
        Agence $agency,
        Direction $direction,
        Departement $department,
        Service $service,
    ): array {
        return [
            'nom' => 'Nouvel agent',
            'email' => 'nouvel-agent@opteam.test',
            'adresse' => 'Conakry',
            'fonction' => 'Agent',
            'role_id' => $role->id,
            'agence_id' => $agency->id,
            'direction_id' => $direction->id,
            'departement_id' => $department->id,
            'service_id' => $service->id,
        ];
    }
}
