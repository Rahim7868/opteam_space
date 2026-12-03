import { Building2, Check, CheckCircle, ClipboardList, Clock, Edit, Eye, MessageSquare, Users, X, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import api, { getApiError } from '../api/client'
import ConfirmModal from '../components/ConfirmModal'
import DetailModal from '../components/DetailModal'
import { formatDate, formatDateOnly } from '../components/dateFormatters'
import ErrorAlert from '../components/ErrorAlert'
import FormModal from '../components/FormModal'
import IconActionButton from '../components/IconActionButton'
import ModificationReviewModal from '../components/ModificationReviewModal'
import { FIXING_FIELD_LABELS } from '../components/modificationReviewLabels'
import PageHeader from '../components/PageHeader'
import { RejectReasonModal, ViewReasonModal } from '../components/RejectReasonModal'
import StatusBadge from '../components/StatusBadge'
import SuccessAlert from '../components/SuccessAlert'
import { useAuth } from '../context/useAuth'

const emptyFixingForm = {
  date_fixing: new Date().toISOString().slice(0, 10),
  devise: 'EUR',
  cours: '',
  piece_jointe: null,
}

// ── Carte stat ─────────────────────────────────────────────────
function StatCard({ label, value, icon: Icon, color, loading }) {
  const colors = {
    blue: 'border-l-blue-600 text-blue-600',
    amber: 'border-l-amber-500 text-amber-600',
    emerald: 'border-l-emerald-500 text-emerald-600',
    rose: 'border-l-rose-500 text-rose-600',
    indigo: 'border-l-indigo-600 text-indigo-600',
    violet: 'border-l-violet-600 text-violet-600',
  }

  return (
    <div className={`rounded-lg border border-slate-200 border-l-4 bg-white p-5 shadow-sm ${colors[color]}`}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-600">{label}</span>
        <Icon size={20} />
      </div>
      {loading ? (
        <div className="mt-3 h-9 w-16 animate-pulse rounded-lg bg-slate-100" />
      ) : (
        <div className="mt-2 text-3xl font-black text-slate-900">{value ?? 0}</div>
      )}
    </div>
  )
}

// ── Ligne fixing récent ────────────────────────────────────────
function FixingRow({
  fixing,
  userId,
  isAdmin,
  canModify,
  canValidate,
  canReject,
  canApproveModification,
  onView,
  onViewModifications,
  onEdit,
  onValidate,
  onReject,
  onViewReason,
}) {
  const modificationPending = fixing.statut_modification === 'en_attente_validation_modification'
  const canEdit = canModify
    && ['en_attente', 'rejete'].includes(fixing.statut)
    && (isAdmin || fixing.createur?.id === userId)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 px-4 py-3 transition hover:bg-slate-50">
      <div className="min-w-0">
        <div className="font-semibold text-slate-800">
          {fixing.devise}{' '}
          <span className="text-slate-500">—</span>{' '}
          {Number(fixing.cours).toFixed(4)}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span>{formatDateOnly(fixing.date_fixing)}</span>
          {fixing.createur && (
            <span>· {fixing.createur.nom}</span>
          )}
          <StatusBadge status={modificationPending ? 'en_attente_validation_modification' : fixing.statut} />
          {fixing.statut === 'rejete' && fixing.commentaire && (
            <IconActionButton
              icon={MessageSquare}
              label="Voir le motif du rejet"
              tone="danger"
              className="h-7 w-7"
              onClick={() => onViewReason(fixing.commentaire)}
            />
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-1">
        {modificationPending && canApproveModification ? (
          <IconActionButton
            icon={Eye}
            label="Voir les modifications"
            tone="info"
            onClick={() => onViewModifications(fixing)}
          />
        ) : (
          <IconActionButton
            icon={Eye}
            label="Voir les détails"
            onClick={() => onView(fixing)}
          />
        )}
        {canEdit && (
          <IconActionButton
            icon={Edit}
            label="Modifier"
            onClick={() => onEdit(fixing)}
          />
        )}
        {canValidate && fixing.statut === 'en_attente' && (
          <IconActionButton
            icon={Check}
            label="Valider"
            tone="success"
            onClick={() => onValidate(fixing.id)}
          />
        )}
        {canReject && fixing.statut === 'en_attente' && (
          <IconActionButton
            icon={X}
            label="Rejeter"
            tone="danger"
            onClick={() => onReject(fixing.id)}
          />
        )}
      </div>
    </div>
  )
}

// ── Skeleton liste ─────────────────────────────────────────────
function ListSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between rounded-lg border border-slate-100 px-4 py-3">
          <div className="space-y-2">
            <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="h-5 w-20 animate-pulse rounded-full bg-slate-100" />
        </div>
      ))}
    </div>
  )
}

// ── Page principale ────────────────────────────────────────────
export default function Dashboard() {
  const { user, hasPermission } = useAuth()
  const [stats, setStats]       = useState({})
  const [loading, setLoading]   = useState(true)
  const [reloadVersion, setReloadVersion] = useState(0)
  const [error, setError]       = useState('')
  const [success, setSuccess]   = useState('')
  const [detailModal, setDetailModal] = useState({ open: false, item: null })
  const [reviewModal, setReviewModal] = useState({ open: false, item: null })
  const [validateConfirm, setValidateConfirm] = useState({ open: false, id: null })
  const [rejectConfirm, setRejectConfirm] = useState({ open: false, id: null })
  const [viewReasonModal, setViewReasonModal] = useState({ open: false, reason: '' })
  const [editingFixing, setEditingFixing] = useState(null)
  const [editForm, setEditForm] = useState(emptyFixingForm)
  const originalEditForm = useRef(null)
  const [editConfirm, setEditConfirm] = useState(false)

  useEffect(() => {
    let active = true
    api.get('/dashboard')
      .then(({ data }) => {
        if (active) setStats(data ?? {})
      })
      .catch((requestError) => {
        if (active) setError(getApiError(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [reloadVersion])

  const canModify = hasPermission('modifier_fixing')
  const canValidate = hasPermission('valider_fixing')
  const canReject = hasPermission('rejeter_fixing')
  const canApproveModification = hasPermission('approuver_modification_fixing')
  const isAdminRole = user?.role?.libelle === 'Admin'
  const isAdmin = user?.role?.libelle === 'Admin'
    || (hasPermission('creer_acteurs') && hasPermission('modifier_acteurs'))

  async function performFixingAction(id, action, payload, successMessage) {
    setError('')
    setSuccess('')

    try {
      const { data } = await api.post(`/fixings/${id}/${action}`, payload ?? {})
      setSuccess(data?.message || successMessage)
      setLoading(true)
      setReloadVersion((version) => version + 1)
    } catch (requestError) {
      setError(getApiError(requestError))
    }
  }

  function startEditFixing(fixing) {
    const formData = {
      date_fixing: fixing.date_fixing,
      devise: fixing.devise,
      cours: String(fixing.cours ?? ''),
      piece_jointe: null,
    }

    setDetailModal({ open: false, item: null })
    setEditingFixing(fixing)
    setEditForm(formData)
    originalEditForm.current = { ...formData }
    setError('')
  }

  function closeEditModal() {
    setEditingFixing(null)
    setEditForm({ ...emptyFixingForm })
    originalEditForm.current = null
  }

  async function submitFixingEdit() {
    if (!canModify || !editingFixing) return
    setError('')
    setSuccess('')

    if (JSON.stringify(editForm) === JSON.stringify(originalEditForm.current)) {
      closeEditModal()
      return
    }

    const payload = new FormData()
    Object.entries(editForm).forEach(([key, value]) => {
      if (value) payload.append(key, value)
    })
    payload.append('_method', 'PUT')

    try {
      const { data } = await api.post(`/fixings/${editingFixing.id}`, payload)
      closeEditModal()
      setSuccess(data?.message || 'Modifications proposées. En attente de validation.')
      setLoading(true)
      setReloadVersion((version) => version + 1)
    } catch (requestError) {
      setError(getApiError(requestError))
    }
  }

  // Cartes toujours visibles
  const baseCards = [
    {
      key: 'fixings_total',
      label: 'Fixings total',
      icon: ClipboardList,
      color: 'blue',
    },
    {
      key: 'fixings_en_attente',
      label: 'En attente',
      icon: Clock,
      color: 'amber',
    },
    {
      key: 'fixings_valides',
      label: 'Validés',
      icon: CheckCircle,
      color: 'emerald',
    },
    {
      key: 'fixings_rejetes',
      label: 'Rejetés',
      icon: XCircle,
      color: 'rose',
    },
  ]

  // Cartes conditionnelles selon permissions
  const extraCards = [
    hasPermission('modifier_acteurs') && {
      key: 'acteurs_total',
      label: 'Acteurs',
      icon: Users,
      color: 'indigo',
    },
    hasPermission('valider_bureau_change') && {
      key: 'bureaux_total',
      label: 'Bureaux de change',
      icon: Building2,
      color: 'violet',
    },
  ].filter(Boolean)

  const cards = [...baseCards, ...extraCards]

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        subtitle="Vue rapide de l'activité."
      />
      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessAlert message={success} onDismiss={() => setSuccess('')} />

      {/* ── Cartes stats ──────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <StatCard
            key={card.key}
            label={card.label}
            value={stats[card.key]}
            icon={card.icon}
            color={card.color}
            loading={loading}
          />
        ))}
      </div>

      {/* ── Grille inférieure ─────────────────────────────── */}
      <div className={`mt-6 grid gap-6 ${
        hasPermission('valider_bureau_change') ? 'lg:grid-cols-2' : 'lg:grid-cols-1'
      }`}>

        {/* Fixings récents */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-950">
            Fixings récents
          </h2>
          {loading ? (
            <ListSkeleton />
          ) : (stats.recent_fixings ?? []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Aucun fixing pour le moment.
            </p>
          ) : (
            <div className="space-y-2">
              {stats.recent_fixings.map((fixing) => (
                <FixingRow
                  key={fixing.id}
                  fixing={fixing}
                  userId={user?.id}
                  isAdmin={isAdmin}
                  canModify={canModify}
                  canValidate={canValidate}
                  canReject={canReject}
                  canApproveModification={canApproveModification}
                  onView={(item) => setDetailModal({ open: true, item })}
                  onViewModifications={(item) => setReviewModal({ open: true, item })}
                  onEdit={startEditFixing}
                  onValidate={(id) => setValidateConfirm({ open: true, id })}
                  onReject={(id) => setRejectConfirm({ open: true, id })}
                  onViewReason={(reason) => setViewReasonModal({ open: true, reason })}
                />
              ))}
            </div>
          )}
        </div>

        {/* Bureaux de change récents (si permission) */}
        {hasPermission('valider_bureau_change') && (
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-base font-bold text-slate-950">
              Bureaux de change récents
            </h2>

            {/* Stats rapides bureaux */}
            <div className="mb-4 grid grid-cols-3 gap-3">
              {[
                { key: 'bureaux_en_attente', label: 'En attente', color: 'text-amber-600 bg-amber-50' },
                { key: 'bureaux_valides',    label: 'Validés',    color: 'text-emerald-600 bg-emerald-50' },
                { key: 'bureaux_rejetes',    label: 'Rejetés',    color: 'text-rose-600 bg-rose-50' },
              ].map(({ key, label, color }) => (
                <div key={key} className={`rounded-lg p-3 text-center ${color}`}>
                  {loading ? (
                    <div className="mx-auto h-6 w-8 animate-pulse rounded bg-current opacity-20" />
                  ) : (
                    <div className="text-xl font-black">{stats[key] ?? 0}</div>
                  )}
                  <div className="mt-1 text-xs font-medium">{label}</div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* ── Audit logs récents (si permission) ────────────── */}
      {hasPermission('modifier_acteurs') && (
        <div className="mt-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-950">
            Activité récente
          </h2>
          {loading ? (
            <ListSkeleton rows={3} />
          ) : (stats.recent_audit_logs ?? []).length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-400">
              Aucune activité récente.
            </p>
          ) : (
            <div className="space-y-2">
              {stats.recent_audit_logs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-800">
                      {log.description}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {log.user?.nom ?? 'Système'}
                    </div>
                  </div>
                  <div className="text-xs text-slate-400">
                    {new Date(log.created_at).toLocaleDateString('fr-FR', {
                      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <FormModal
        open={Boolean(editingFixing)}
        onClose={closeEditModal}
        title="Modifier le fixing"
        subtitle="Renseignez le cours et joignez un justificatif si nécessaire."
        editing
        closeOnEscape={!editConfirm}
        size="max-w-3xl"
      >
        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setEditConfirm(true)
          }}
          className="grid gap-4 md:grid-cols-2"
        >
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Date du fixing
            <input
              type="date"
              className="field"
              value={editForm.date_fixing}
              onChange={(event) => setEditForm({ ...editForm, date_fixing: event.target.value })}
              required
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Devise
            <select
              className="field"
              value={editForm.devise}
              onChange={(event) => setEditForm({ ...editForm, devise: event.target.value })}
              required
            >
              {['EUR', 'USD', 'GBP', 'CAD', 'CHF', 'XOF'].map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Cours
            <input
              className="field"
              placeholder="Cours (ex: 655.957) *"
              value={editForm.cours}
              onChange={(event) => setEditForm({ ...editForm, cours: event.target.value })}
              required
            />
          </label>
          <div className="grid gap-1.5 text-sm font-medium text-slate-700">
            <span>
              Pièce jointe <span className="font-normal text-slate-400">(facultatif)</span>
            </span>
            <input
              id="dashboard-fixing-attachment"
              type="file"
              className="peer sr-only"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(event) => setEditForm({ ...editForm, piece_jointe: event.target.files[0] })}
            />
            <label
              htmlFor="dashboard-fixing-attachment"
              className="field flex cursor-pointer items-center justify-between gap-3 peer-focus-visible:ring-4 peer-focus-visible:ring-teal-100"
            >
              <span className={editForm.piece_jointe ? 'truncate' : 'text-slate-500'}>
                {editForm.piece_jointe?.name || 'Choisissez un fichier !'}
              </span>
              <span className="shrink-0 text-xs font-semibold text-teal-700">Parcourir</span>
            </label>
          </div>
          <div className="col-span-full mt-2 flex flex-col-reverse justify-end gap-2 border-t border-slate-100 pt-4 sm:flex-row">
            <button type="button" onClick={closeEditModal} className="btn btn-secondary">
              Annuler
            </button>
            <button className="btn btn-primary">
              <Check size={16} /> Enregistrer les modifications
            </button>
          </div>
        </form>
      </FormModal>

      <ConfirmModal
        open={editConfirm}
        title="Confirmer la modification ?"
        message="Les modifications seront proposées et soumises à validation."
        confirmText="Enregistrer"
        onConfirm={async () => {
          setEditConfirm(false)
          await submitFixingEdit()
        }}
        onCancel={() => setEditConfirm(false)}
      />

      <ConfirmModal
        open={validateConfirm.open}
        title="Confirmer la validation ?"
        message="Le fixing sera marqué comme validé."
        confirmText="Valider"
        onConfirm={async () => {
          const id = validateConfirm.id
          setValidateConfirm({ open: false, id: null })
          if (id) await performFixingAction(id, 'valider', null, 'Fixing validé.')
        }}
        onCancel={() => setValidateConfirm({ open: false, id: null })}
      />

      <RejectReasonModal
        open={rejectConfirm.open}
        title="Rejeter ce fixing"
        message="Indique le motif du rejet."
        onConfirm={async (commentaire) => {
          const id = rejectConfirm.id
          setRejectConfirm({ open: false, id: null })
          if (id) {
            await performFixingAction(
              id,
              'rejeter',
              { commentaire },
              'Fixing rejeté.'
            )
          }
        }}
        onCancel={() => setRejectConfirm({ open: false, id: null })}
      />

      <ModificationReviewModal
        open={reviewModal.open}
        item={reviewModal.item}
        fieldLabels={FIXING_FIELD_LABELS}
        canApprove={isAdminRole || reviewModal.item?.modification_proposee_par !== user?.id}
        onConfirm={async () => {
          const id = reviewModal.item?.id
          setReviewModal({ open: false, item: null })
          if (id) {
            await performFixingAction(
              id,
              'approuver-modification',
              null,
              'Modifications appliquées définitivement.'
            )
          }
        }}
        onReject={async () => {
          const id = reviewModal.item?.id
          setReviewModal({ open: false, item: null })
          if (id) {
            await performFixingAction(
              id,
              'rejeter-modification',
              null,
              'Modifications rejetées. Les données restent inchangées.'
            )
          }
        }}
        onClose={() => setReviewModal({ open: false, item: null })}
      />

      <ViewReasonModal
        open={viewReasonModal.open}
        title="Motif du rejet du fixing"
        reason={viewReasonModal.reason}
        onClose={() => setViewReasonModal({ open: false, reason: '' })}
      />

      <DetailModal
        open={detailModal.open}
        onClose={() => setDetailModal({ open: false, item: null })}
        title={detailModal.item
          ? `${detailModal.item.devise} — ${formatDateOnly(detailModal.item.date_fixing)}`
          : 'Fixing'}
        fields={detailModal.item ? [
          { label: 'Date du fixing', value: formatDateOnly(detailModal.item.date_fixing) },
          { label: 'Devise', value: detailModal.item.devise },
          { label: 'Cours', value: Number(detailModal.item.cours).toLocaleString('fr-FR', { maximumFractionDigits: 6 }) },
          {
            label: 'Variation',
            value: detailModal.item.variation != null
              ? `${Number(detailModal.item.variation) > 0 ? '+' : ''}${Number(detailModal.item.variation).toLocaleString('fr-FR', { maximumFractionDigits: 6 })}`
              : '—',
          },
          { label: 'Créateur', value: detailModal.item.createur?.nom ?? '—' },
          { label: 'Statut', value: <StatusBadge status={detailModal.item.statut} /> },
          ...(detailModal.item.statut === 'valide'
            ? [{ label: 'Validé par', value: detailModal.item.validateur?.nom ?? '—' }]
            : []),
          ...(detailModal.item.statut === 'rejete'
            ? [{ label: 'Refusé par', value: detailModal.item.validateur?.nom ?? '—' }]
            : []),
          ...(detailModal.item.statut === 'rejete' && detailModal.item.commentaire
            ? [{ label: 'Motif de rejet', value: detailModal.item.commentaire }]
            : []),
          {
            label: 'Pièce jointe',
            value: detailModal.item.piece_jointe_url ? (
              <a
                href={detailModal.item.piece_jointe_url}
                target="_blank"
                rel="noreferrer"
                className="text-teal-600 hover:underline text-xs font-semibold"
              >
                Voir la pièce jointe
              </a>
            ) : '—',
          },
          { label: 'Créé le', value: formatDate(detailModal.item.created_at) },
          { label: 'Mis à jour le', value: formatDate(detailModal.item.updated_at) },
        ] : []}
        footer={
          detailModal.item?.statut_modification !== 'en_attente_validation_modification'
          && detailModal.item
          && (
            <>
              {canValidate && detailModal.item.statut === 'en_attente' && (
                <IconActionButton
                  icon={Check}
                  label="Valider"
                  tone="success"
                  onClick={() => {
                    const id = detailModal.item.id
                    setDetailModal({ open: false, item: null })
                    setValidateConfirm({ open: true, id })
                  }}
                />
              )}
              {canReject && detailModal.item.statut === 'en_attente' && (
                <IconActionButton
                  icon={X}
                  label="Rejeter"
                  tone="danger"
                  onClick={() => {
                    const id = detailModal.item.id
                    setDetailModal({ open: false, item: null })
                    setRejectConfirm({ open: true, id })
                  }}
                />
              )}
              {canModify
                && ['en_attente', 'rejete'].includes(detailModal.item.statut)
                && (isAdmin || detailModal.item.createur?.id === user?.id) && (
                  <IconActionButton
                    icon={Edit}
                    label="Modifier"
                    onClick={() => {
                      const item = detailModal.item
                      setDetailModal({ open: false, item: null })
                      startEditFixing(item)
                    }}
                  />
                )}
            </>
          )
        }
      />
    </>
  )
}