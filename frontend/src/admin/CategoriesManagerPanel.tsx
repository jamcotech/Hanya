import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  createAdminCategory,
  createAdminSize,
  deleteAdminCategory,
  fetchAdminCategories,
  fetchAdminSizes,
} from '../services/api';
import type { CategoryRef } from '../types/hero';

export function CategoriesManagerPanel() {
  const [categories, setCategories] = useState<CategoryRef[]>([]);
  const [sizes, setSizes] = useState<{ id: number; name: string; display_order: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [newSize, setNewSize] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cats, sz] = await Promise.all([fetchAdminCategories(), fetchAdminSizes()]);
      setCategories(cats);
      setSizes(sz);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load categories.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await createAdminCategory({
        name: newName.trim(),
        slug: newSlug.trim().toLowerCase(),
        parent_id: parentId ? Number(parentId) : null,
        display_order: categories.length,
        is_active: true,
      });
      setNewName('');
      setNewSlug('');
      setSuccess('Category created.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create category.');
    }
  };

  const handleAddSize = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSize.trim()) return;
    setError(null);
    try {
      await createAdminSize(newSize.trim());
      setNewSize('');
      setSuccess('Size added.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add size.');
    }
  };

  const parents = categories.filter((c) => c.parent_id === null);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-editorial text-2xl text-white">Men &amp; Women Categories &amp; Sizes</h2>
        <p className="text-xs text-neutral-400">
          Organize primary categories, subcategories, and available garment sizes
        </p>
      </div>

      {error && (
        <div className="border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Categories Tree + Add Form */}
        <div className="space-y-6 lg:col-span-8">
          <form
            onSubmit={handleAddCategory}
            className="grid grid-cols-1 gap-3 border border-neutral-800 bg-neutral-900/40 p-4 sm:grid-cols-4 text-xs"
          >
            <input
              type="text"
              required
              placeholder="Subcategory Name"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setNewSlug(
                  e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, '')
                );
              }}
              className="border border-neutral-700 bg-neutral-950 px-3 py-2 text-white"
            />
            <input
              type="text"
              required
              placeholder="Slug (e.g. women-silk)"
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              className="border border-neutral-700 bg-neutral-950 px-3 py-2 text-white"
            />
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="border border-neutral-700 bg-neutral-950 px-3 py-2 text-white"
            >
              <option value="">Top-Level Category</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  Under {p.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 bg-white px-4 py-2 font-semibold uppercase tracking-wider text-neutral-950 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>

          {loading ? (
            <div className="border border-neutral-800 p-8 text-center text-xs text-neutral-400">
              Loading categories...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {parents.map((parent) => {
                const subs = categories.filter((c) => c.parent_id === parent.id);
                return (
                  <div key={parent.id} className="border border-neutral-800 bg-neutral-900/40 p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                      <h3 className="font-editorial text-xl text-white">{parent.name}</h3>
                      <span className="text-[11px] text-neutral-400">/{parent.slug}</span>
                    </div>
                    <ul className="space-y-1.5 text-xs">
                      {subs.map((sub) => (
                        <li
                          key={sub.id}
                          className="flex items-center justify-between border border-neutral-800/70 bg-neutral-950/60 px-3 py-2"
                        >
                          <span>
                            {sub.name} <span className="text-neutral-500">({sub.slug})</span>
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteAdminCategory(sub.id);
                              loadAll();
                            }}
                            className="text-neutral-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Sizes Manager */}
        <div className="space-y-4 border border-neutral-800 bg-neutral-900/40 p-5 lg:col-span-4">
          <h3 className="font-editorial text-xl text-white">Default Garment Sizes</h3>
          <form onSubmit={handleAddSize} className="flex gap-2 text-xs">
            <input
              type="text"
              required
              placeholder="New Size (e.g. 4XL)"
              value={newSize}
              onChange={(e) => setNewSize(e.target.value)}
              className="min-w-0 flex-1 border border-neutral-700 bg-neutral-950 px-3 py-2 text-white"
            />
            <button
              type="submit"
              className="bg-white px-4 py-2 font-semibold uppercase tracking-wider text-neutral-950 cursor-pointer"
            >
              Add
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => (
              <span
                key={s.id}
                className="border border-neutral-700 bg-neutral-950 px-3 py-1.5 text-xs text-neutral-200"
              >
                {s.name}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
