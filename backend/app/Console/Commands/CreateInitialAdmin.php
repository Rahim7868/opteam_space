<?php

namespace App\Console\Commands;

use App\Models\Role;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class CreateInitialAdmin extends Command
{
    protected $signature = 'admin:create';

    protected $description = 'Create the first Admin account securely';

    public function handle(): int
    {
        $adminRole = Role::query()->where('libelle', 'Admin')->first();

        if ($adminRole === null) {
            $this->error('Role Admin introuvable. Lancez d’abord les migrations et le seeder.');

            return self::FAILURE;
        }

        if (User::query()->where('role_id', $adminRole->id)->exists()) {
            $this->error('Un compte Admin existe déjà. Cette commande ne crée que le premier Admin.');

            return self::FAILURE;
        }

        $name = trim((string) $this->ask('Nom complet'));
        $email = strtolower(trim((string) $this->ask('Adresse email')));

        if ($name === '' || strlen($name) > 255) {
            $this->error('Le nom est obligatoire et ne doit pas dépasser 255 caractères.');

            return self::FAILURE;
        }

        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false || strlen($email) > 255) {
            $this->error('Veuillez saisir une adresse email valide.');

            return self::FAILURE;
        }

        if (User::query()->where('email', $email)->exists()) {
            $this->error('Cette adresse email est déjà utilisée.');

            return self::FAILURE;
        }

        $password = $this->secret('Mot de passe temporaire (12 caractères minimum)');
        $confirmation = $this->secret('Confirmer le mot de passe');

        if ($password === null || strlen($password) < 12 || $password !== $confirmation) {
            $this->error('Le mot de passe doit contenir au moins 12 caractères et les deux saisies doivent correspondre.');

            return self::FAILURE;
        }

        DB::transaction(function () use ($adminRole, $name, $email, $password): void {
            User::query()->create([
                'nom' => $name,
                'email' => $email,
                'password' => Hash::make($password),
                'role_id' => $adminRole->id,
                'is_active' => true,
                'must_change_password' => true,
            ]);
        });

        $this->info("Compte Admin créé pour {$email}. Le mot de passe devra être changé à la première connexion.");

        return self::SUCCESS;
    }
}
