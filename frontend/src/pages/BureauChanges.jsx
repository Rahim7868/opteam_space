import { Archive, Check, Edit, Eye, FileDown, FileSpreadsheet, ListChecks, MessageSquare, Plus, Search, Upload, X, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import api, { getApiError } from '../api/client'
import ArchiveModal from '../components/ArchiveModal'
import ConfirmModal from '../components/ConfirmModal'
import DataTable from '../components/DataTable'
import IconActionButton from '../components/IconActionButton'
import ErrorAlert from '../components/ErrorAlert'
import SuccessAlert from '../components/SuccessAlert'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/useAuth'
import ModificationReviewModal from '../components/ModificationReviewModal'
import { BUREAU_FIELD_LABELS } from '../components/modificationReviewLabels'
import { RejectReasonModal, ViewReasonModal } from '../components/RejectReasonModal'
import DetailModal from '../components/DetailModal'
import { formatDate, formatDateOnly } from '../components/dateFormatters'
import FormModal from '../components/FormModal'

const emptyForm = {
  numero_ordre: '', designation: '', numero_agrement: '',
  date_expiration_agrement: '',
  representant_legal: '', contact: '', adresse: '',
}

function appendExportTimezone(params) {
  params.append('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
}

export default function BureauChanges() {
  const { hasPermission, user } = useAuth()

  const canCreate   = hasPermission('creer_bureau_change')
  const canModify   = hasPermission('modifier_bureau_change')
  const canValidate = hasPermission('valider_bureau_change')
  const canReject   = hasPermission('rejeter_bureau_change')
  const canViewAll  = hasPermission('consulter_bureau_change')

  const canExportPdf = hasPermission('exporter_bureau_pdf')
  const canExportExcel = hasPermission('exporter_bureau_excel')
  const canImport = hasPermission('importer_bureau')

  const canApprouverModification = hasPermission('approuver_modification_bureau')

  // ARCHIVAGE : permissions
  const canArchive     = hasPermission('archiver_bureau_change')
  const canRestore     = hasPermission('restaurer_bureau_change')
  const canForceDelete = hasPermission('supprimer_definitivement_bureau_change')
  const canSeeArchives = canArchive || canRestore || canForceDelete

  // Admin peut modifier les bureaux des autres
  const isAdminRole = user?.role?.libelle === 'Admin'
  const isAdmin = user?.role?.libelle === 'Admin' || (hasPermission('creer_acteurs') && hasPermission('modifier_acteurs'))

  const [rows, setRows]       = useState([])
  const [meta, setMeta]       = useState(null)
  const [loadedFilterKey, setLoadedFilterKey] = useState(null)
  const [loading, setLoading] = useState(true)
  const defaultFilters = { search: '', statut: '', date_debut: '', date_fin: '', createur_id: '', page: 1 }
  const [filters, setFilters] = useState(defaultFilters)
  const currentFilterKey = JSON.stringify(
    Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))
  )
  const hasFilteredResults = !loading
    && loadedFilterKey === currentFilterKey
    && Number(meta?.total ?? 0) > 0
  const [form, setForm]       = useState(emptyForm)
  const [editing, setEditing] = useState(null)
  const [formModalOpen, setFormModalOpen] = useState(false)
  const [error, setError]     = useState('')
  const [success, setSuccess] = useState('')
  const originalForm          = useRef(null)
  const [createurs, setCreateurs] = useState([])

  // Import Excel
  const [importModal, setImportModal]   = useState(false)
  const [importFile, setImportFile]     = useState(null)
  const [importing, setImporting]       = useState(false)
  const [importResult, setImportResult] = useState(null)

  // Confirmation modals
  const [submitConfirm, setSubmitConfirm]       = useState(false)
  const [validateConfirm, setValidateConfirm]   = useState({ open: false, id: null })
  const [rejectConfirm, setRejectConfirm]       = useState({ open: false, id: null })
  const [reviewModal, setReviewModal]           = useState({ open: false, item: null })
  const [viewReasonModal, setViewReasonModal] = useState({ open: false, reason: '' })
  const [detailModal, setDetailModal]         = useState({ open: false, item: null })

  // ARCHIVAGE : états
  const [archiveConfirm, setArchiveConfirm]   = useState({ open: false, id: null })
  const [archiveOpen, setArchiveOpen]         = useState(false)
  const [archives, setArchives]               = useState([])
  const [archivesLoading, setArchivesLoading] = useState(false)
  const [selectedIds, setSelectedIds]         = useState([])
  const [selectionMode, setSelectionMode]     = useState(false)
  const [bulkArchiveConfirm, setBulkArchiveConfirm] = useState(false)
  const [bulkApproveConfirm, setBulkApproveConfirm] = useState(false)

  // Charger la liste des créateurs
  useEffect(() => {
    api.get('/users', { params: { per_page: 1000 } })
      .then(({ data }) => setCreateurs(data.data ?? []))
      .catch(() => {})
  }, [])

  function resetFilters() {
    updateFilters(defaultFilters)
  }

  function updateFilters(nextFilters) {
    setSelectedIds([])
    setFilters(nextFilters)
  }

  function openCreateModal() {
    setEditing(null)
    setForm({ ...emptyForm })
    originalForm.current = null
    setError('')
    setFormModalOpen(true)
  }

  function closeFormModal() {
    setFormModalOpen(false)
    setEditing(null)
    setForm({ ...emptyForm })
    originalForm.current = null
  }

  // Exports
  function exportPdf() {
    if (!canExportPdf || !hasFilteredResults) return
    const params = new URLSearchParams()
    if (filters.search) params.append('search', filters.search)
    if (filters.statut) params.append('statut', filters.statut)
    if (filters.date_debut) params.append('date_debut', filters.date_debut)
    if (filters.date_fin) params.append('date_fin', filters.date_fin)
    if (filters.createur_id) params.append('createur_id', filters.createur_id)
    appendExportTimezone(params)

    api.get(`/export/bureau-changes-pdf?${params.toString()}`, {
      responseType: 'blob'
    })
    .then((response) => {
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `bureaux_change_${new Date().toISOString().slice(0, 10)}.pdf`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    })
    .catch((err) => {
      setError(getApiError(err))
    })
  }

  function exportExcel() {
    if (!canExportExcel || !hasFilteredResults) return
    const params = new URLSearchParams()
    if (filters.search) params.append('search', filters.search)
    if (filters.statut) params.append('statut', filters.statut)
    if (filters.date_debut) params.append('date_debut', filters.date_debut)
    if (filters.date_fin) params.append('date_fin', filters.date_fin)
    if (filters.createur_id) params.append('createur_id', filters.createur_id)
    appendExportTimezone(params)

    api.get(`/export/bureau-changes-excel?${params.toString()}`, {
      responseType: 'blob'
    })
    .then((response) => {
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `bureaux_change_${new Date().toISOString().slice(0, 10)}.xlsx`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    })
    .catch((err) => {
      setError(getApiError(err))
    })
  }

  // API
  function load() {
    setLoading(true)
    const params = Object.fromEntries(
      Object.entries(filters).filter(([, v]) => v !== '')
    )
    const filterKey = JSON.stringify(params)
    api.get('/bureau-changes', { params })
      .then(({ data }) => {
        setRows(data.data)
        setMeta(data.meta)
        setLoadedFilterKey(filterKey)
      })
      .finally(() => setLoading(false))
  }

  useEffect(load, [filters])

  // ARCHIVAGE : fonctions
  function loadArchives() {
    setArchivesLoading(true)
    api.get('/bureau-changes/archives')
      .then(({ data }) => setArchives(data.data ?? data))
      .catch((err) => setError(getApiError(err)))
      .finally(() => setArchivesLoading(false))
  }

  function openArchives() {
    setArchiveOpen(true)
    loadArchives()
  }

  async function archiver(id) {
    setError(''); setSuccess('')
    try {
      const { data } = await api.delete(`/bureau-changes/${id}`)
      setSuccess(data?.message || 'Bureau de change archivé.')
      setSelectedIds((current) => current.filter((selectedId) => selectedId !== id))
      load()
    } catch (err) {
      setError(getApiError(err))
    }
  }

  async function archiverPlusieurs() {
    setError(''); setSuccess('')
    try {
      const { data } = await api.post('/bureau-changes/archiver-en-masse', { ids: archivableIds })
      setSuccess(data?.message || `${archivableIds.length} bureau(x) de change archivé(s).`)
      setSelectedIds([])
      setBulkArchiveConfirm(false)
      load()
    } catch (err) {
      setError(getApiError(err))
    }
  }

  async function validerPlusieurs() {
    setError(''); setSuccess('')
    try {
      const { data } = await api.post('/bureau-changes/valider-en-masse', { ids: approvableIds })
      setSuccess(data?.message || `${approvableIds.length} bureau(x) de change approuvé(s).`)
      setSelectedIds([])
      setBulkApproveConfirm(false)
      load()
    } catch (err) {
      setError(getApiError(err))
    }
  }

  async function restaurerBureau(row) {
    const { data } = await api.post(`/bureau-changes/${row.id}/restaurer`)
    load()
    loadArchives()
    return data.message
  }

  async function supprimerDefinitivement(row) {
    const { data } = await api.delete(`/bureau-changes/${row.id}/definitif`)
    loadArchives()
    return data.message
  }

  async function restaurerPlusieurs(ids) {
    const { data } = await api.post('/bureau-changes/restaurer-en-masse', { ids })
    load()
    loadArchives()
    return data.message
  }

  async function supprimerDefinitivementPlusieurs(ids) {
    const { data } = await api.post('/bureau-changes/supprimer-definitivement-en-masse', { ids })
    loadArchives()
    return data.message
  }

  function toggleSelectedRows(ids) {
    setSelectedIds((current) => {
      const allSelected = ids.length > 0 && ids.every((id) => current.includes(id))
      if (allSelected) return current.filter((id) => !ids.includes(id))
      return [...new Set([...current, ...ids])]
    })
  }

  function toggleSelectionMode() {
    if (selectionMode) {
      setSelectionMode(false)
      setSelectedIds([])
      return
    }

    setSelectionMode(true)
  }

  // CRUD
  async function submit() {
    setError(''); setSuccess('')
    try {
      if (editing) {
        if (JSON.stringify(form) === JSON.stringify(originalForm.current)) {
          closeFormModal()
          return
        }
        const { data } = await api.put(`/bureau-changes/${editing}`, form)
        setSuccess(data?.message || 'Modifications proposées. En attente de validation.')
      } else {
        await api.post('/bureau-changes', form)
        setSuccess('Bureau de change créé avec succès.')
      }
      closeFormModal()
      load()
    } catch (err) {
      setError(getApiError(err))
    }
  }

  async function valider(id) {
    try {
      await api.post(`/bureau-changes/${id}/valider`)
      setSuccess('Bureau de change validé.')
      setSelectedIds((current) => current.filter((selectedId) => selectedId !== id))
      load()
    } catch (err) {
      setError(getApiError(err))
    }
  }

  async function rejeter(id, commentaire = '') {
    try {
      await api.post(`/bureau-changes/${id}/rejeter`, { commentaire })
      setSuccess('Bureau de change rejeté.')
      load()
    } catch (err) {
      setError(getApiError(err))
    }
  }

  async function approuverModification(id) {
    try {
      await api.post(`/bureau-changes/${id}/approuver-modification`)
      setSuccess('Modifications appliquées définitivement.')
      load()
    } catch (err) {
      setError(getApiError(err))
    }
  }

  async function rejeterModification(id) {
    try {
      await api.post(`/bureau-changes/${id}/rejeter-modification`)
      setSuccess('Modifications rejetées. Les données restent inchangées.')
      load()
    } catch (err) {
      setError(getApiError(err))
    }
  }

  function startEdit(row) {
    setDetailModal({ open: false, item: null })
    setEditing(row.id)
    const data = {
      numero_ordre:       row.numero_ordre ?? '',
      designation:        row.designation,
      numero_agrement:    row.numero_agrement,
      date_expiration_agrement: row.date_expiration_agrement || '',
      representant_legal: row.representant_legal,
      contact:            row.contact ?? '',
      adresse:            row.adresse ?? '',
    }
    setForm(data)
    originalForm.current = { ...data }
    setError('')
    setFormModalOpen(true)
  }

  // Import
  async function handleImport(e) {
    e.preventDefault()
    if (!importFile) return

    setImporting(true)
    setImportResult(null)

    const payload = new FormData()
    payload.append('fichier', importFile)

    try {
      const { data } = await api.post('/bureau-changes/import', payload)
      setImportResult(data)
      load()
    } catch (err) {
      // If the backend returned structured import errors (422), show them in the modal
      const responseData = err.response?.data
      if (err.response?.status === 422 && responseData?.errors) {
        setImportResult(responseData)
      } else {
        setError(getApiError(err))
        setImportModal(false)
      }
    } finally {
      setImporting(false)
    }
  }

  // Colonnes
  const archivableIds = selectedIds.filter((id) => rows.some((row) =>
    row.id === id && row.statut_modification !== 'en_attente_validation_modification'
  ))
  const approvableIds = selectedIds.filter((id) => rows.some((row) =>
    row.id === id && row.statut === 'en_attente'
  ))
  const selectableIds = rows.filter((row) =>
    (canArchive && row.statut_modification !== 'en_attente_validation_modification')
    || (canValidate && row.statut === 'en_attente')
  ).map((row) => row.id)

  const columns = [
    ...(selectionMode ? [{
      key: 'selection',
      label: (
        <input
          type="checkbox"
          aria-label="Sélectionner tous les bureaux éligibles de cette page"
          className="h-4 w-4 accent-teal-700"
          checked={selectableIds.length > 0 && selectableIds.every((id) => selectedIds.includes(id))}
          onChange={() => toggleSelectedRows(selectableIds)}
        />
      ),
      render: (row) => {
        const selectable = (canArchive && row.statut_modification !== 'en_attente_validation_modification')
          || (canValidate && row.statut === 'en_attente')

        return selectable ? (
          <input
            type="checkbox"
            aria-label={`Sélectionner ${row.designation}`}
            className="h-4 w-4 accent-teal-700"
            checked={selectedIds.includes(row.id)}
            onChange={() => toggleSelectedRows([row.id])}
          />
        ) : <span className="text-slate-300">—</span>
      },
    }] : []),
    { key: 'numero_ordre',       label: 'N° Ordre' },
    { key: 'designation',        label: 'Désignation' },
    { key: 'numero_agrement',    label: 'N° Agrément' },
    {
      key: 'expiration',
      label: 'Expiration agrément',
      render: (row) => {
        if (!row.date_expiration_agrement) {
          return <span className="text-slate-400 text-xs">—</span>
        }

        const expiration = new Date(row.date_expiration_agrement)
        const now = new Date()
        const daysLeft = Math.ceil((expiration - now) / (1000 * 60 * 60 * 24))

        if (daysLeft < 0) {
          return <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200">Expiré</span>
        }

        if (daysLeft <= 30) {
          return <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200">Expire dans {daysLeft} jour{daysLeft > 1 ? 's' : ''}</span>
        }

        return <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">Valide</span>
      }
    },
    { key: 'representant_legal', label: 'Représentant' },
    {
      key: 'contact', label: 'Contact',
      render: (row) => row.contact || <span className="text-slate-400">N/A</span>,
    },
    {
      key: 'adresse', label: 'Adresse',
      render: (row) => row.adresse || <span className="text-slate-400">N/A</span>,
    },
    {
      key: 'createur', label: 'Créé par',
      render: (row) => row.createur?.nom ?? <span className="text-slate-400">N/A</span>,
    },
    {
      key: 'statut',
      label: 'Statut',
      render: (row) => {
        let actorName = null
        const isModificationPending = row.statut_modification === 'en_attente_validation_modification'

        if (!isModificationPending && (row.statut === 'valide' || row.statut === 'rejete')) {
          if (row.validateur?.id && row.validateur?.id !== row.createur?.id) {
            actorName = row.validateur?.nom
          }
        }

        const showRejectReason = row.statut === 'rejete' && row.commentaire && !isModificationPending

        return (
          <div className="flex flex-col items-start gap-0.5">
            <StatusBadge status={isModificationPending ? 'en_attente_validation_modification' : row.statut} />
            {actorName && (
              <span className="text-[11px] italic text-slate-500 font-normal">
                {actorName}
              </span>
            )}
            {showRejectReason && (
              <IconActionButton
                icon={MessageSquare}
                label="Voir le motif"
                tone="danger"
                onClick={() => setViewReasonModal({ open: true, reason: row.commentaire })}
                className="mt-1 h-8 w-8"
              />
            )}
          </div>
        )
      },
    },
    {
      key: 'actions', label: 'Actions',
      render: (row) => (
        <div className="flex gap-1">
          {canValidate && row.statut === 'en_attente' && (
            <IconActionButton
              icon={Check}
              label="Approuver"
              tone="success"
              onClick={() => setValidateConfirm({ open: true, id: row.id })}
            />
          )}
          {canReject && row.statut === 'en_attente' && (
            <IconActionButton
              icon={X}
              label="Rejeter"
              tone="danger"
              onClick={() => setRejectConfirm({ open: true, id: row.id })}
            />
          )}
          {canModify && (row.statut === 'en_attente' || row.statut === 'rejete') && (isAdmin || row.createur?.id === user?.id) && (
            <IconActionButton icon={Edit} label="Modifier" onClick={() => startEdit(row)} />
          )}
          {row.statut_modification === 'en_attente_validation_modification' && canApprouverModification ? (
            <IconActionButton
              icon={Eye}
              label="Voir les modifications"
              tone="info"
              onClick={() => setReviewModal({ open: true, item: row })}
            />
          ) : (
            <IconActionButton
              icon={Eye}
              label="Voir"
              onClick={() => setDetailModal({ open: true, item: row })}
            />
          )}
          {/* ARCHIVAGE : bouton Archiver (masqué si une modification est en attente) */}
          {canArchive && row.statut_modification !== 'en_attente_validation_modification' && (
            <IconActionButton
              icon={Archive}
              label="Archiver"
              tone="warning"
              onClick={() => setArchiveConfirm({ open: true, id: row.id })}
            />
          )}
        </div>
      ),
    },
  ]

  // ARCHIVAGE : colonnes du modal Archives
  const archiveColumns = [
    { key: 'numero_ordre',    label: 'N° Ordre' },
    { key: 'designation',     label: 'Désignation' },
    { key: 'numero_agrement', label: 'N° Agrément' },
    {
      key: 'createur', label: 'Créé par',
      render: (row) => row.createur?.nom ?? <span className="text-slate-400">N/A</span>,
    },
    {
      key: 'statut', label: 'Statut',
      render: (row) => <StatusBadge status={row.statut} />,
    },
    {
      key: 'deleted_at', label: 'Archivé le',
      render: (row) => formatDate(row.deleted_at),
    },
  ]

  return (
    <>
      <PageHeader
        title="Bureaux de change"
        subtitle={
          canViewAll
            ? "Consultation de tous les bureaux de change du système."
            : "Consultation de vos bureaux de change uniquement."
        }
        action={
          <div className="flex gap-2">
            {canCreate && (
              <button onClick={openCreateModal} className="btn btn-primary">
                <Plus size={16} /> Ajouter un bureau
              </button>
            )}
            <button
              onClick={exportPdf}
              disabled={!canExportPdf || !hasFilteredResults}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all ${
                canExportPdf && hasFilteredResults
                  ? 'bg-red-500 hover:bg-red-600 hover:shadow-md cursor-pointer'
                  : 'bg-gray-400 cursor-not-allowed opacity-50'
              }`}
              title={!canExportPdf ? 'Permission d’export PDF requise.' : !hasFilteredResults ? 'Aucun résultat à exporter pour ces filtres.' : 'Exporter en PDF'}
            >
              <FileDown size={16} /> PDF
            </button>
            <button
              onClick={exportExcel}
              disabled={!canExportExcel || !hasFilteredResults}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all ${
                canExportExcel && hasFilteredResults
                  ? 'bg-green-600 hover:bg-green-700 hover:shadow-md cursor-pointer'
                  : 'bg-gray-400 cursor-not-allowed opacity-50'
              }`}
              title={!canExportExcel ? 'Permission d’export Excel requise.' : !hasFilteredResults ? 'Aucun résultat à exporter pour ces filtres.' : 'Exporter en Excel'}
            >
              <FileSpreadsheet size={16} /> Excel
            </button>
            <button
              onClick={() => { setImportModal(true); setImportResult(null); setImportFile(null) }}
              disabled={!canImport}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all ${
                canImport
                  ? 'bg-teal-600 hover:bg-teal-700 hover:shadow-md cursor-pointer'
                  : 'bg-gray-400 cursor-not-allowed opacity-50'
              }`}
            >
              <Upload size={16} /> Importer Excel
            </button>
            {/* ARCHIVAGE : bouton Archives */}
            {canSeeArchives && (
              <button
                onClick={openArchives}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-slate-800 hover:shadow-md"
              >
                <Archive size={16} /> Archives
              </button>
            )}
          </div>
        }
      />

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessAlert message={success} onDismiss={() => setSuccess('')} />

      {/* Filtres */}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
          <input className="field pl-9 w-full"
            placeholder="Rechercher..."
            value={filters.search}
            onChange={(e) => updateFilters({ ...filters, search: e.target.value, page: 1 })} />
        </div>
        <select className="field w-full" value={filters.statut}
          onChange={(e) => updateFilters({ ...filters, statut: e.target.value, page: 1 })}>
          <option value="">Tout les status</option>
          <option value="en_attente">En attente</option>
          <option value="valide">Validés</option>
          <option value="rejete">Rejetés</option>
        </select>
        <input
          type="date"
          className="field w-full"
          placeholder="Date début"
          value={filters.date_debut || ''}
          onChange={(e) => updateFilters({ ...filters, date_debut: e.target.value, page: 1 })}
        />
        <input
          type="date"
          className="field w-full"
          placeholder="Date fin"
          value={filters.date_fin || ''}
          onChange={(e) => updateFilters({ ...filters, date_fin: e.target.value, page: 1 })}
        />
        <select className="field w-full" value={filters.createur_id}
          onChange={(e) => updateFilters({ ...filters, createur_id: e.target.value, page: 1 })}>
          <option value="">Tous les créateurs</option>
          {createurs.map((u) => (
            <option key={u.id} value={u.id}>{u.nom}</option>
          ))}
        </select>
        <button
          onClick={resetFilters}
          className="inline-flex h-10 items-center justify-center gap-1 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 transition"
        >
          <RefreshCw size={14} /> Réinitialiser
        </button>
      </div>

      {/* Formulaire création/modification */}
      {(editing ? canModify : canCreate) && (
        <FormModal
          open={formModalOpen}
          onClose={closeFormModal}
          title={editing ? 'Modifier le bureau de change' : 'Ajouter un bureau de change'}
          subtitle="Complétez les informations administratives et les coordonnées du bureau."
          editing={Boolean(editing)}
          closeOnEscape={!submitConfirm}
          size="max-w-4xl"
        >
        <form onSubmit={(e) => { e.preventDefault(); setSubmitConfirm(true) }}
          className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4 sm:p-5">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                N° Ordre <span className="text-slate-700">*</span>
              </label>
              <input className="field mt-1" placeholder="Ex: BC001"
                value={form.numero_ordre}
                onChange={(e) => setForm({ ...form, numero_ordre: e.target.value })}
                required />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Désignation <span className="text-slate-700">*</span>
              </label>
              <input className="field mt-1" placeholder="Nom du bureau"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                required />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                N° Agrément <span className="text-slate-700">*</span>
              </label>
              <input className="field mt-1" placeholder="Ex: AGR-2024-001"
                value={form.numero_agrement}
                onChange={(e) => setForm({ ...form, numero_agrement: e.target.value })}
                required />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                 Date d'expiration de l'agrément (facultatif)
              </label>
              <input
                type="date"
                className="field mt-1"
                value={form.date_expiration_agrement || ''}
                onChange={(e) => setForm({ ...form, date_expiration_agrement: e.target.value })}
              />
              <p className="mt-1 text-xs text-slate-400">
                Un rappel sera envoyé 30 jours avant l'expiration.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Représentant légal <span className="text-slate-700">*</span>
              </label>
              <input className="field mt-1" placeholder="Nom du représentant"
                value={form.representant_legal}
                onChange={(e) => setForm({ ...form, representant_legal: e.target.value })}
                required />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Contact
              </label>
              <input className="field mt-1" placeholder="Votre numéro de telephone"
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })} />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Adresse
              </label>
              <input className="field mt-1" placeholder="votre adresse"
                value={form.adresse}
                onChange={(e) => setForm({ ...form, adresse: e.target.value })} />
            </div>
          </div>

          <div className="mt-5 flex flex-col-reverse justify-end gap-2 border-t border-slate-200 pt-4 sm:flex-row">
            <button type="button" onClick={closeFormModal} className="btn btn-secondary">
              Annuler
            </button>
            <button className="btn btn-primary">
              <Plus size={16} /> {editing ? 'Enregistrer' : 'Ajouter'}
            </button>
          </div>
        </form>
        </FormModal>
      )}

      {(canArchive || canValidate) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <button
            type="button"
            aria-pressed={selectionMode}
            onClick={toggleSelectionMode}
            className="btn btn-secondary"
          >
            <ListChecks size={16} />
            {selectionMode ? 'Annuler la sélection' : 'Sélectionner'}
          </button>
          {selectionMode && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-slate-600">
                {selectedIds.length} {selectedIds.length === 1 ? 'bureau sélectionné' : 'bureaux sélectionnés'}
              </span>
              <div className="flex gap-1">
                {canValidate && (
                  <IconActionButton
                    icon={Check}
                    label={`Approuver ${approvableIds.length} bureau(x) sélectionné(s)`}
                    tone="success"
                    disabled={approvableIds.length === 0}
                    onClick={() => setBulkApproveConfirm(true)}
                  />
                )}
                {canArchive && (
                  <IconActionButton
                    icon={Archive}
                    label={`Archiver ${archivableIds.length} bureau(x) sélectionné(s)`}
                    tone="warning"
                    disabled={archivableIds.length === 0}
                    onClick={() => setBulkArchiveConfirm(true)}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <DataTable
        columns={columns}
        rows={rows}
        meta={meta}
        loading={loading}
        onPage={(page) => updateFilters({ ...filters, page })}
      />

      {/* Modals */}
      <ConfirmModal
        open={submitConfirm}
        title={editing ? 'Confirmer la modification ?' : 'Confirmer la création ?'}
        message={editing ? 'Les modifications seront enregistrées définitivement.' : 'Êtes-vous sûr de vouloir créer cet élément ?'}
        confirmText={editing ? 'Enregistrer' : 'Confirmer'}
        onConfirm={async () => { setSubmitConfirm(false); await submit() }}
        onCancel={() => setSubmitConfirm(false)}
      />

      <ConfirmModal
        open={validateConfirm.open}
        title="Confirmer l'approbation ?"
        message="Êtes-vous sûr de vouloir approuver ce bureau de change ?"
        confirmText="Approuver"
        onConfirm={async () => {
          const id = validateConfirm.id
          setValidateConfirm({ open: false, id: null })
          await valider(id)
        }}
        onCancel={() => setValidateConfirm({ open: false, id: null })}
      />

      {/* ARCHIVAGE : confirmation avant d'archiver */}
      <ConfirmModal
        open={archiveConfirm.open}
        title="Confirmer l'archivage ?"
        message="Ce bureau de change sera déplacé dans les archives. Vous pourrez le restaurer à tout moment."
        confirmText="Archiver"
        onConfirm={async () => {
          const id = archiveConfirm.id
          setArchiveConfirm({ open: false, id: null })
          await archiver(id)
        }}
        onCancel={() => setArchiveConfirm({ open: false, id: null })}
      />

      <ConfirmModal
        open={bulkArchiveConfirm}
        title="Confirmer l’archivage groupé"
        message="La sélection sera déplacée dans les archives. Aucun bureau ne sera archivé si un élément a une modification en attente."
        confirmText="Archiver la sélection"
        onConfirm={archiverPlusieurs}
        onCancel={() => setBulkArchiveConfirm(false)}
      />

      <ConfirmModal
        open={bulkApproveConfirm}
        title="Confirmer l’approbation groupée"
        message={`Les ${approvableIds.length} bureaux sélectionnés seront approuvés.`}
        confirmText="Approuver la sélection"
        onConfirm={validerPlusieurs}
        onCancel={() => setBulkApproveConfirm(false)}
      />

      <RejectReasonModal
        open={rejectConfirm.open}
        title="Refuser ce bureau de change"
        message="Êtes-vous sûr de vouloir refuser ce bureau de change ? Vous pouvez indiquer la raison du refus ci-dessous :"
        onConfirm={async (reason) => {
          const id = rejectConfirm.id
          setRejectConfirm({ open: false, id: null })
          await rejeter(id, reason)
        }}
        onCancel={() => setRejectConfirm({ open: false, id: null })}
      />

      <ViewReasonModal
        open={viewReasonModal.open}
        title="Motif du refus du bureau de change"
        reason={viewReasonModal.reason}
        onClose={() => setViewReasonModal({ open: false, reason: '' })}
      />

      <ModificationReviewModal
        open={reviewModal.open}
        item={reviewModal.item}
        fieldLabels={BUREAU_FIELD_LABELS}
        canApprove={isAdminRole || reviewModal.item?.modification_proposee_par !== user?.id}
        onConfirm={async () => {
          const id = reviewModal.item?.id
          setReviewModal({ open: false, item: null })
          if (id) await approuverModification(id)
        }}
        onReject={async () => {
          const id = reviewModal.item?.id
          setReviewModal({ open: false, item: null })
          if (id) await rejeterModification(id)
        }}
        onClose={() => setReviewModal({ open: false, item: null })}
      />

      {/* ARCHIVAGE : modal des archives */}
      <ArchiveModal
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title="Bureaux de change archivés"
        itemLabel="ce bureau de change"
        columns={archiveColumns}
        rows={archives}
        loading={archivesLoading}
        canRestore={canRestore}
        canForceDelete={canForceDelete}
        onRestore={restaurerBureau}
        onForceDelete={supprimerDefinitivement}
        onRestoreMany={restaurerPlusieurs}
        onForceDeleteMany={supprimerDefinitivementPlusieurs}
      />

      {/* Modal Import Excel */}
      {importModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-800">
              Importer des bureaux de change
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Le fichier Excel doit contenir les colonnes dans cet ordre :
            </p>

            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    {['numero_ordre', 'designation', 'numero_agrement', 'date_expiration_agrement', 'representant_legal', 'contact', 'adresse'].map(h => (
                      <th key={h} className="px-2 py-1.5 text-left font-semibold text-slate-600">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-slate-100">
                    <td className="px-2 py-1.5 text-slate-500">BC001</td>
                    <td className="px-2 py-1.5 text-slate-500">Bureau A</td>
                    <td className="px-2 py-1.5 text-slate-500">AGR-001</td>
                    <td className="px-2 py-1.5 text-slate-500">2025-12-31</td>
                    <td className="px-2 py-1.5 text-slate-500">Jean Dupont</td>
                    <td className="px-2 py-1.5 text-slate-500">620...</td>
                    <td className="px-2 py-1.5 text-slate-500">Conakry</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {importResult && (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-sm font-semibold text-emerald-700">
                  {importResult.imported} bureau(x) importé(s)
                  {importResult.skipped > 0 && ` — ${importResult.skipped} ignoré(s)`}
                </p>
                {importResult.errors?.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {importResult.errors.map((err, i) => (
                      <li key={i} className="text-xs text-amber-700">{err}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {!importResult && (
              <form onSubmit={handleImport} className="mt-4">
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="field"
                  onChange={(e) => setImportFile(e.target.files[0])}
                  required
                />
                <div className="mt-4 flex justify-end gap-3">
                  <button type="button"
                    onClick={() => setImportModal(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                    Annuler
                  </button>
                  <button type="submit" disabled={importing || !importFile}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50">
                    {importing
                      ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      : <Upload size={16} />
                    }
                    {importing ? 'Importation...' : 'Importer'}
                  </button>
                </div>
              </form>
            )}

            {importResult && (
              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => { setImportModal(false); setImportResult(null) }}
                  className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700">
                  Fermer
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <DetailModal
        open={detailModal.open}
        onClose={() => setDetailModal({ open: false, item: null })}
        title={detailModal.item ? `${detailModal.item.designation}` : 'Bureau de change'}
        fields={detailModal.item ? [
          { label: 'N° Ordre', value: detailModal.item.numero_ordre },
          { label: 'Désignation', value: detailModal.item.designation },
          { label: 'N° Agrément', value: detailModal.item.numero_agrement },
          {
            label: "Date d'expiration agrément",
            value: formatDateOnly(detailModal.item.date_expiration_agrement),
          },
          { label: 'Représentant légal', value: detailModal.item.representant_legal },
          { label: 'Contact', value: detailModal.item.contact },
          { label: 'Adresse', value: detailModal.item.adresse },
          { label: 'Créé par', value: detailModal.item.createur?.nom ?? '—' },
          {
            label: 'Statut',
            value: <StatusBadge status={detailModal.item.statut} />,
          },
          ...(detailModal.item.statut === 'valide'
            ? [{ label: 'Validé par', value: detailModal.item.validateur?.nom ?? '—' }]
            : []),
          ...(detailModal.item.statut === 'rejete'
            ? [{ label: 'Refusé par', value: detailModal.item.validateur?.nom ?? '—' }]
            : []),
          ...(detailModal.item.statut === 'rejete' && (detailModal.item.commentaire || detailModal.item.motif)
            ? [{ label: 'Motif de rejet', value: detailModal.item.commentaire || detailModal.item.motif }]
            : []),
          { label: 'Créé le', value: formatDate(detailModal.item.created_at) },
          { label: 'Mis à jour le', value: formatDate(detailModal.item.updated_at) },
        ] : []}
        footer={detailModal.item?.statut_modification !== 'en_attente_validation_modification' && detailModal.item && (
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
                  onClick={() => startEdit(detailModal.item)}
                />
              )}
            {canArchive && ['en_attente', 'valide', 'rejete'].includes(detailModal.item.statut) && (
              <IconActionButton
                icon={Archive}
                label="Archiver"
                tone="warning"
                onClick={() => {
                  const id = detailModal.item.id
                  setDetailModal({ open: false, item: null })
                  setArchiveConfirm({ open: true, id })
                }}
              />
            )}
          </>
        )}
      />
    </>
  )
}