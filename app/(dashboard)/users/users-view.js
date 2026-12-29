"use client";

import { useRouter } from "next/navigation";
import { useState, useCallback, useMemo, useEffect } from "react";
import { TableEditDeleteActions } from "@/components/table-edit-delete-actions";
import {
  FilterableTableHead,
  TableMobileColumnFilters,
  buildHeaderFilterProps,
} from "@/components/table-header-filter";
import { useTableColumnFilters } from "@/hooks/use-table-column-filters";
import { useBreakpoint } from "@/hooks/use-breakpoint";
import { formatDateEsSv } from "@/lib/datetime";
import {
  tableHeadClass,
  tableMobileListAltClass,
  tableScrollBodyClass,
  tableViewRootClass,
  tableViewSectionClass,
  tableViewSectionTitleClass,
} from "@/lib/table-scroll-shell";
import { usePermissions } from "../permissions-provider";
import {
  createUserAction,
  updateUserAction,
  deleteUserAction,
  getRolesForSelectAction,
} from "./actions";

const EMPTY_FORM = {
  email: "",
  full_name: "",
  password: "",
  role_id: "",
};

export function UsersView({ initialUsers, fetchError }) {
  const router = useRouter();
  const breakpoint = useBreakpoint();
  const isMobile = breakpoint === "mobile";
  const users = initialUsers;
  const [formOpen, setFormOpen] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roles, setRoles] = useState([]);
  const { can } = usePermissions();
  const canCreate = can("users", "create");
  const canEdit = can("users", "edit");
  const canDelete = can("users", "delete");

  useEffect(() => {
    getRolesForSelectAction().then((result) => {
      if (!result.error && result.roles) setRoles(result.roles);
    });
  }, []);

  const isEditing = formOpen && formOpen !== "create";

  const searchedUsers = useMemo(() => {
    if (!searchQuery.trim()) return users;
    const q = searchQuery.trim().toLowerCase();
    return users.filter(
      (u) =>
        (u.email ?? "").toLowerCase().includes(q) ||
        (u.full_name ?? "").toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const filterColumns = useMemo(
    () => [
      {
        id: "name",
        label: "Nombre",
        getValue: (user) => user.full_name || "—",
      },
      { id: "email", label: "Correo", getValue: (user) => user.email },
      {
        id: "role",
        label: "Rol",
        getValue: (user) => user.role_name || "Sin rol",
      },
      {
        id: "created",
        label: "Creado",
        getValue: (user) => formatDateEsSv(user.created_at),
      },
    ],
    []
  );
  const columnFilters = useTableColumnFilters({
    rows: searchedUsers,
    columns: filterColumns,
  });
  const filteredUsers = columnFilters.filteredRows;

  const openCreate = useCallback(() => {
    setFormOpen("create");
    setFormData(EMPTY_FORM);
    setFormError(null);
  }, []);

  const openEdit = useCallback((user) => {
    setFormOpen(user);
    setFormData({
      email: user.email ?? "",
      full_name: user.full_name ?? "",
      password: "",
      role_id: user.role_id ?? "",
    });
    setFormError(null);
  }, []);

  const closeForm = useCallback(() => {
    setFormOpen(null);
    setFormData(EMPTY_FORM);
    setFormError(null);
  }, []);

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);
    setIsSubmitting(true);

    if (isEditing) {
      const result = await updateUserAction(formOpen.id, formData);
      setIsSubmitting(false);
      if (result.error) {
        setFormError(result.error);
        return;
      }
      closeForm();
      router.refresh();
      return;
    }

    const result = await createUserAction(formData);
    setIsSubmitting(false);
    if (result.error) {
      setFormError(result.error);
      return;
    }
    closeForm();
    router.refresh();
  };

  const handleDeleteClick = useCallback((user) => {
    setDeleteTarget(user);
    setDeleteError(null);
  }, []);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);
    const result = await deleteUserAction(deleteTarget.id);
    setIsDeleting(false);
    if (result.error) {
      setDeleteError(result.error);
      return;
    }
    setDeleteTarget(null);
    router.refresh();
  };

  const handleDeleteCancel = useCallback(() => {
    setDeleteTarget(null);
    setDeleteError(null);
  }, []);

  const inputClass =
    "w-full rounded-xl border border-marea/20 bg-crema px-3 py-2.5 text-tinta placeholder-marea/60 transition-all duration-200 focus:border-marea focus:outline-none focus:ring-2 focus:ring-marea/20 disabled:opacity-50      ";

  return (
    <div className={tableViewRootClass}>
      <header className="shrink-0 space-y-1.5">
        <div className="flex flex-col items-stretch gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="h-10 w-1 shrink-0 rounded-full bg-ambar"
              aria-hidden
            />
            <h1 className="text-2xl font-bold tracking-tight text-tinta tablet:text-3xl">
              Usuarios
            </h1>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-11 w-fit shrink-0 items-center justify-center rounded-xl bg-ambar px-5 text-sm font-medium text-tinta transition-all duration-200 hover:bg-ambar/90 focus:outline-none focus:ring-2 focus:ring-marea focus:ring-offset-2"
              aria-label="Agregar usuario"
            >
              Agregar usuario
            </button>
          )}
        </div>
        <p className="pl-4 text-sm text-tinta lg:text-marea tablet:text-base">
          Gestionar los usuarios del sistema (acceso e inicio de sesión).
          {users.length > 0 ? (
            <>
              {" "}
              <span className="font-medium text-tinta">
                {users.length}{" "}
                {users.length === 1 ? "usuario" : "usuarios"}
              </span>
            </>
          ) : null}
        </p>
      </header>

      {fetchError && (
        <div
          role="alert"
          className="shrink-0 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {fetchError}
        </div>
      )}

      {users.length > 0 && (
        <div className="flex shrink-0 flex-col gap-2 tablet:flex-row tablet:items-center">
          <div className="relative min-w-0 flex-1">
            <label htmlFor="user-search" className="sr-only">
              Buscar por nombre o correo
            </label>
            <input
              id="user-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre o correo..."
              className="w-full rounded-full border border-marea/30 bg-crema pl-10 pr-4 py-2.5 text-tinta placeholder-marea/60 transition-all duration-200 focus:border-marea focus:outline-none focus:ring-2 focus:ring-marea/20"
              aria-label="Buscar usuarios por nombre o correo"
            />
            <svg
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-marea"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
          {isMobile ? (
            <TableMobileColumnFilters
              columns={filterColumns}
              filters={columnFilters}
            />
          ) : null}
        </div>
      )}

      <div className={tableViewSectionClass}>
        <div className={tableViewSectionTitleClass}>
          <h2 className="text-sm font-semibold text-crema">
            Lista de usuarios
          </h2>
        </div>

        {users.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-5 px-4 py-20 text-center">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-bruma text-tinta"
              aria-hidden
            >
              <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                />
              </svg>
            </div>
            <p className="text-sm text-tinta lg:text-marea">
              {fetchError
                ? "No se pudieron cargar los usuarios."
                : "Aún no hay usuarios. Agrega tu primer usuario para comenzar."}
            </p>
            {!fetchError && canCreate && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-ambar px-5 text-sm font-medium text-tinta transition-all hover:bg-ambar/90"
                aria-label="Agregar usuario"
              >
                Agregar usuario
              </button>
            )}
          </div>
        ) : searchedUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-5 px-4 py-20 text-center">
            <p className="text-sm text-tinta lg:text-marea">
              No se encontraron usuarios con ese criterio de búsqueda.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-marea/20 bg-crema px-5 text-sm font-medium text-tinta transition-all hover:bg-crema"
              aria-label="Limpiar búsqueda"
            >
              Limpiar búsqueda
            </button>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-5 px-4 py-20 text-center">
            <p className="text-sm text-tinta lg:text-marea">
              No se encontraron resultados con los filtros de columna.
            </p>
            <button
              type="button"
              onClick={() => columnFilters.clearAllFilters()}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-marea/20 bg-crema px-5 text-sm font-medium text-tinta transition-all hover:bg-crema"
              aria-label="Limpiar filtros de columna"
            >
              Limpiar filtros
            </button>
          </div>
        ) : isMobile ? (
          <ul className={tableMobileListAltClass} role="list">
            {filteredUsers.map((user, index) => (
              <li
                key={user.id}
                className="flex flex-col gap-2 px-4 py-4 first:pt-4 last:pb-4 transition-colors hover:bg-bruma/40 tablet:px-6"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-medium text-tinta lg:text-marea" aria-hidden>
                    {index + 1}.
                  </span>
                  <span className="font-semibold text-tinta">
                    {user.full_name || "—"}
                  </span>
                  <span className="text-sm text-tinta lg:text-marea">
                    {user.email}
                  </span>
                  <span className="text-xs text-tinta lg:text-marea">
                    Rol: {user.role_name || "Sin rol"}
                  </span>
                  <span className="text-xs text-tinta lg:text-marea">
                    {formatDateEsSv(user.created_at)}
                  </span>
                </div>
                <TableEditDeleteActions
                  canEdit={canEdit}
                  canDelete={canDelete}
                  editLabel={`Editar ${user.email}`}
                  deleteLabel={`Eliminar ${user.email}`}
                  onEdit={() => openEdit(user)}
                  onDelete={() => handleDeleteClick(user)}
                  className="flex items-center gap-2 pt-2 lg:gap-1"
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className={tableScrollBodyClass}>
            <table className="w-full text-left text-sm" role="grid">
              <thead className={tableHeadClass}>
                <tr className="border-b border-bruma">
                  <th className="hidden w-12 px-2 py-3.5 font-semibold text-tinta lg:table-cell tablet:px-4" scope="col">
                    #
                  </th>
                  <FilterableTableHead
                    label="Nombre"
                    className="px-4 py-3.5 font-semibold text-tinta tablet:px-6"
                    filter={buildHeaderFilterProps(columnFilters, "name", "Nombre")}
                  />
                  <FilterableTableHead
                    label="Correo"
                    className="hidden px-4 py-3.5 font-semibold text-tinta lg:table-cell tablet:px-6"
                    filter={buildHeaderFilterProps(columnFilters, "email", "Correo")}
                  />
                  <FilterableTableHead
                    label="Rol"
                    className="px-4 py-3.5 font-semibold text-tinta tablet:px-6"
                    filter={buildHeaderFilterProps(columnFilters, "role", "Rol")}
                  />
                  <FilterableTableHead
                    label="Creado"
                    className="hidden px-4 py-3.5 font-semibold text-tinta lg:table-cell tablet:px-6"
                    filter={buildHeaderFilterProps(columnFilters, "created", "Creado")}
                  />
                  {(canEdit || canDelete) && (
                  <th className="px-4 py-3.5 font-semibold text-tinta tablet:px-6">
                    Acciones
                  </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user, index) => (
                  <tr
                    key={user.id}
                    className="border-b border-bruma last:border-0 transition-colors hover:bg-bruma/40"
                  >
                    <td className="hidden w-12 px-2 py-3.5 text-marea lg:table-cell tablet:px-4" aria-label={`Fila ${index + 1}`}>
                      {index + 1}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-tinta tablet:px-6">
                      {user.full_name || "—"}
                    </td>
                    <td className="hidden px-4 py-3.5 text-marea lg:table-cell tablet:px-6">
                      {user.email}
                    </td>
                    <td className="px-4 py-3.5 text-marea tablet:px-6">
                      {user.role_name || "Sin rol"}
                    </td>
                    <td className="hidden px-4 py-3.5 text-marea lg:table-cell tablet:px-6">
                      {formatDateEsSv(user.created_at)}
                    </td>
                    {(canEdit || canDelete) && (
                    <td className="px-4 py-3.5 tablet:px-6">
                      <TableEditDeleteActions
                        canEdit={canEdit}
                        canDelete={canDelete}
                        editLabel={`Editar ${user.email}`}
                        deleteLabel={`Eliminar ${user.email}`}
                        onEdit={() => openEdit(user)}
                        onDelete={() => handleDeleteClick(user)}
                      />
                    </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create/Edit modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm tablet:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-form-title"
        >
          <div
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-marea/20 bg-crema p-6 shadow-xl tablet:p-8"
            onKeyDown={(e) => e.key === "Escape" && closeForm()}
          >
            <h2 id="user-form-title" className="text-xl font-bold text-tinta">
              {isEditing ? "Editar usuario" : "Agregar usuario"}
            </h2>
            <form onSubmit={handleFormSubmit} className="mt-6 flex flex-col gap-5">
              <div>
                <label
                  htmlFor="user-full-name"
                  className="mb-1.5 block text-sm font-medium text-tinta"
                >
                  Nombre
                </label>
                <input
                  id="user-full-name"
                  type="text"
                  value={formData.full_name}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, full_name: e.target.value }))
                  }
                  disabled={isSubmitting}
                  placeholder="Ej: Juan Pérez"
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor="user-email"
                  className="mb-1.5 block text-sm font-medium text-tinta"
                >
                  Correo <span className="text-red-500">*</span>
                </label>
                <input
                  id="user-email"
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, email: e.target.value }))
                  }
                  disabled={isSubmitting}
                  placeholder="correo@ejemplo.com"
                  className={inputClass}
                  aria-invalid={!!formError}
                />
              </div>
              <div>
                <label
                  htmlFor="user-password"
                  className="mb-1.5 block text-sm font-medium text-tinta"
                >
                  Contraseña {!isEditing && <span className="text-red-500">*</span>}
                </label>
                <input
                  id="user-password"
                  type="password"
                  required={!isEditing}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, password: e.target.value }))
                  }
                  disabled={isSubmitting}
                  placeholder={isEditing ? "Dejar en blanco para no cambiar" : "Mínimo 6 caracteres"}
                  autoComplete="new-password"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-tinta lg:text-marea">
                  {isEditing
                    ? "Escribe una nueva contraseña solo si deseas cambiarla."
                    : "Mínimo 6 caracteres."}
                </p>
              </div>
              <div>
                <label
                  htmlFor="user-role"
                  className="mb-1.5 block text-sm font-medium text-tinta"
                >
                  Rol
                </label>
                <select
                  id="user-role"
                  value={formData.role_id}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, role_id: e.target.value }))
                  }
                  disabled={isSubmitting}
                  className={inputClass}
                  aria-label="Seleccionar rol del usuario"
                >
                  <option value="">Sin rol</option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700"
                >
                  {formError}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={isSubmitting}
                  className="flex-1 rounded-xl border border-marea/20 bg-crema px-4 py-3 text-sm font-medium text-tinta transition-all hover:bg-crema disabled:opacity-50"
                  aria-label="Cancelar"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 rounded-xl bg-ambar px-4 py-3 text-sm font-medium text-tinta transition-all hover:bg-ambar/90 focus:outline-none focus:ring-2 focus:ring-marea focus:ring-offset-2 disabled:opacity-50"
                  aria-busy={isSubmitting}
                  aria-label={isEditing ? "Guardar cambios" : "Crear usuario"}
                >
                  {isSubmitting ? "Guardando…" : isEditing ? "Guardar" : "Crear"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          aria-describedby="delete-dialog-desc"
        >
          <div className="w-full max-w-sm rounded-2xl border border-marea/20 bg-crema p-6 shadow-xl">
            <h2 id="delete-dialog-title" className="text-xl font-bold text-tinta">
              Eliminar usuario
            </h2>
            <p id="delete-dialog-desc" className="mt-2 text-sm text-tinta lg:text-marea">
              ¿Estás seguro de que deseas eliminar a{" "}
              <strong>{deleteTarget.full_name || deleteTarget.email}</strong>
              ? Esta acción no se puede deshacer.
            </p>
            {deleteError && (
              <div
                role="alert"
                className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700"
              >
                {deleteError}
              </div>
            )}
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={handleDeleteCancel}
                disabled={isDeleting}
                className="flex-1 rounded-xl border border-marea/20 bg-crema px-4 py-3 text-sm font-medium text-tinta transition-all hover:bg-crema disabled:opacity-50"
                aria-label="Cancelar"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-medium text-white transition-all hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50"
                aria-busy={isDeleting}
                aria-label="Eliminar usuario"
              >
                {isDeleting ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
