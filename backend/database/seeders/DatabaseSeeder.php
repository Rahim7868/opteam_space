<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $permissions = [
            'creer_fixing',
            'modifier_fixing',
            'valider_fixing',
            'rejeter_fixing',
            'consulter_fixing',
            'exporter_fixing_pdf',
            'exporter_fixing_excel',
            'approuver_modification_fixing',
            'creer_bureau_change',
            'modifier_bureau_change',
            'valider_bureau_change',
            'rejeter_bureau_change',
            'consulter_bureau_change',
            'exporter_bureau_pdf',
            'exporter_bureau_excel',
            'importer_bureau',
            'approuver_modification_bureau',
            'archiver_bureau_change',
            'restaurer_bureau_change',
            'supprimer_definitivement_bureau_change',
            'creer_acteurs',
            'modifier_acteurs',
            'desactiver_acteurs',
            'approuver_modification_user',
            'gerer_roles',
            'gerer_permissions',
            'gerer_rapports',
            'gerer_agences',
            'gerer_directions',
            'gerer_departements',
            'gerer_services',
            'consulter_audits',
            'supprimer_audit_actions_utilisateurs',
            'supprimer_audit_fixings_bureaux',
            'supprimer_audit_locaux',
            'supprimer_audit_utilisateurs_roles_permissions',
            'exporter_audit_actions_utilisateurs_pdf',
            'exporter_audit_actions_utilisateurs_excel',
            'exporter_audit_fixings_bureaux_pdf',
            'exporter_audit_fixings_bureaux_excel',
            'exporter_audit_locaux_pdf',
            'exporter_audit_locaux_excel',
            'exporter_audit_utilisateurs_roles_permissions_pdf',
            'exporter_audit_utilisateurs_roles_permissions_excel',
        ];

        $permissionModels = collect($permissions)
            ->map(fn (string $libelle) => Permission::firstOrCreate(['libelle' => $libelle]));

        $adminRole = Role::firstOrCreate(['libelle' => 'Admin']);
        $adminRole->permissions()->sync($permissionModels->pluck('id')->all());
    }
}
