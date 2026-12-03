<?php

use App\Http\Controllers\ExportController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\PermissionController;
use App\Http\Controllers\AgenceController;
use App\Http\Controllers\DirectionController;
use App\Http\Controllers\DepartementController;
use App\Http\Controllers\ServiceController;
use App\Http\Controllers\FixingController;
use App\Http\Controllers\BureauChangeController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\AuditLogController;
use App\Http\Controllers\ForgotPasswordController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\ReportRecipientController;
use Illuminate\Support\Facades\Route;

// ── Auth publique avec rate limiting strict ────────────────────
// Limites par adresse IP et adresse email pour ne pas pénaliser les autres comptes.
Route::middleware('throttle:login')->group(function () {
    Route::post('/auth/login', [AuthController::class, 'login']);
});

// ── Routes mot de passe oublié (avec rate limiting) ───────────
Route::middleware('throttle:5,10')->group(function () {
    Route::post('/password/email', [ForgotPasswordController::class, 'sendResetLinkEmail']);
    Route::post('/password/reset', [ForgotPasswordController::class, 'resetPassword']);
});

// ── Auth protégée ─────────────────────────────────────────────
// Ces routes restent accessibles pendant le changement obligatoire du mot de passe.
Route::middleware('auth:sanctum')->group(function () {

    Route::get('/auth/me',      [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/auth/change-password', [AuthController::class, 'changePassword']);
});

// Toutes les autres routes authentifiées nécessitent un mot de passe déjà changé.
Route::middleware(['auth:sanctum', 'password.changed'])->group(function () {

    Route::put('/profile/password', [ProfileController::class, 'updatePassword']);

    // ── Notifications ─────────────────────────────────────────
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::patch('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markRead']);

    // ── Destinataires des rapports ────────────────────────────
    Route::middleware('permission:gerer_rapports')->group(function () {
        Route::patch('/report-recipients/{reportRecipient}/status', [ReportRecipientController::class, 'updateStatus']);
        Route::patch('/report-recipients/{reportRecipient}/attachments', [ReportRecipientController::class, 'updateAttachments']);
        Route::apiResource('report-recipients', ReportRecipientController::class)->except(['show']);
    });
    
    // ── Export Fixings ──────────────────────────────────────────
    Route::get('/export/fixings-pdf', [ExportController::class, 'exportFixingsPdf']);
    Route::get('/export/fixings-excel', [ExportController::class, 'exportFixingsExcel']);
    
    // ── Export Bureaux de change ────────────────────────────────
    Route::get('/export/bureau-changes-pdf', [ExportController::class, 'exportBureauChangesPdf']);
    Route::get('/export/bureau-changes-excel', [ExportController::class, 'exportBureauChangesExcel']);
    
    // ── Approbation des modifications Fixings ───────────────────
    Route::post('/fixings/{fixing}/approuver-modification', [FixingController::class, 'approuverModification']);
    Route::post('/fixings/{fixing}/rejeter-modification', [FixingController::class, 'rejeterModification']);
    
    // ── Approbation des modifications Bureaux de change ────────
    Route::post('/bureau-changes/{bureauChange}/approuver-modification', [BureauChangeController::class, 'approuverModification']);
    Route::post('/bureau-changes/{bureauChange}/rejeter-modification', [BureauChangeController::class, 'rejeterModification']);
    
    // ── Approbation des modifications Acteurs ──────────────────
    Route::post('/users/{user}/approuver-modification', [UserController::class, 'approuverModification']);
    Route::post('/users/{user}/rejeter-modification', [UserController::class, 'rejeterModification']);

    // ── Dashboard ──────────────────────────────────────────────
    Route::get('/dashboard', DashboardController::class);

    // ── Structure organisationnelle ────────────────────────────
    Route::apiResource('agences',      AgenceController::class);
    Route::apiResource('directions',   DirectionController::class);
    Route::apiResource('departements', DepartementController::class);
    Route::apiResource('services',     ServiceController::class);

    // ── Gestion acteurs ────────────────────────────────────────
    Route::get('/users/desactives',             [UserController::class, 'desactives']);
    Route::apiResource('users', UserController::class);
    Route::patch('/users/{user}/toggle-status', [UserController::class, 'toggleStatus']);
    Route::post('/users/{user}/permissions',    [UserController::class, 'assignPermissions']);

    // ── Rôles & Permissions ────────────────────────────────────
    Route::apiResource('roles',       RoleController::class);
    Route::apiResource('permissions', PermissionController::class);

    // ── Fixings ────────────────────────────────────────────────
    Route::apiResource('fixings', FixingController::class);
    Route::post('/fixings/{fixing}/valider', [FixingController::class, 'valider']);
    Route::post('/fixings/{fixing}/rejeter', [FixingController::class, 'rejeter']);

    // ── Bureaux de change ──────────────────────────────────────
    // Les routes fixes (archives, import, restaurer, definitif) doivent
    // rester AVANT apiResource, sinon Laravel les prendrait pour un identifiant.
    Route::get('/bureau-changes/archives',          [BureauChangeController::class, 'archives']);
    Route::post('/bureau-changes/import',           [BureauChangeController::class, 'import']);
    Route::post('/bureau-changes/archiver-en-masse', [BureauChangeController::class, 'archiveMany']);
    Route::post('/bureau-changes/valider-en-masse', [BureauChangeController::class, 'validateMany']);
    Route::post('/bureau-changes/restaurer-en-masse', [BureauChangeController::class, 'restoreMany']);
    Route::post('/bureau-changes/supprimer-definitivement-en-masse', [BureauChangeController::class, 'forceDeleteMany']);
    Route::post('/bureau-changes/{id}/restaurer',   [BureauChangeController::class, 'restore']);
    Route::delete('/bureau-changes/{id}/definitif', [BureauChangeController::class, 'forceDelete']);
    Route::apiResource('bureau-changes', BureauChangeController::class);
    Route::post('/bureau-changes/{bureauChange}/valider', [BureauChangeController::class, 'valider']);
    Route::post('/bureau-changes/{bureauChange}/rejeter', [BureauChangeController::class, 'rejeter']);

    // ── Audit logs ─────────────────────────────────────────────
    Route::get('/audit-logs', [AuditLogController::class, 'index']);
    Route::get('/export/audit-logs/pdf', [AuditLogController::class, 'exportPdf']);
    Route::get('/export/audit-logs/excel', [AuditLogController::class, 'exportExcel']);
    Route::delete('/audit-logs/bulk', [AuditLogController::class, 'destroyMany']);
    Route::delete('/audit-logs/{auditLog}', [AuditLogController::class, 'destroy']);

});