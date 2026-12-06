import { Edit3, Eye, EyeOff, Plus, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  assignCollectionProducts,
  createAdminCollection,
  deleteAdminCollection,
  fetchAdminCollections,
  fetchAdminProducts,
  updateAdminCollection,
  uploadCollectionBanner,
} from '../services/api';
import type { Collection, Product } from '../types/hero';

export function CollectionsManagerPanel() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [editing, setEditing] = useState<Collection | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [desktopBanner, setDesktopBanner] = useState('');
  const [mobileBanner, setMobileBanner] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [displayOrder, setDisplayOrder] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cols, prods] = await Promise.all([fetchAdminCollections(), fetchAdminProducts()]);
      setCollections(cols);
      setProducts(prods);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load collections.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openModal = (col: Collection | null) => {
    setEditing(col);
    if (col) {
      setName(col.name);
      setSlug(col.slug);
      setDescription(col.description);
      setDesktopBanner(col.desktop_banner);
      setMobileBanner(col.mobile_banner);
      setSeoTitle(col.seo_title);
      setSeoDescription(col.seo_description);
      setDisplayOrder(col.display_order);
      setIsActive(col.is_active);
      setSelectedProductIds(col.product_ids || []);
    } else {
      setName('');
      setSlug('');
      setDescription('');
      setDesktopBanner('');
      setMobileBanner('');
      setSeoTitle('');
      setSeoDescription('');
      setDisplayOrder(collections.length);
      setIsActive(true);
      setSelectedProductIds([]);
    }
    setModalOpen(true);
  };

  const handleBannerUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'desktop' | 'mobile'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadCollectionBanner(file);
      if (target === 'desktop') {
        setDesktopBanner(res.url);
        if (!mobileBanner) setMobileBanner(res.url);
      } else {
        setMobileBanner(res.url);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Banner upload failed.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        description: description.trim(),
        desktop_banner: desktopBanner.trim(),
        mobile_banner: mobileBanner.trim(),
        seo_title: seoTitle.trim(),
        seo_description: seoDescription.trim(),
        display_order: displayOrder,
        is_active: isActive,
      };
      const saved = editing
        ? await updateAdminCollection(editing.id, payload)
        : await createAdminCollection(payload);

      await assignCollectionProducts(saved.id, selectedProductIds);
      setModalOpen(false);
      setSuccess(`Collection "${saved.name}" saved.`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (col: Collection) => {
    try {
      await updateAdminCollection(col.id, {
        name: col.name,
        slug: col.slug,
        description: col.description,
        desktop_banner: col.desktop_banner,
        mobile_banner: col.mobile_banner,
        seo_title: col.seo_title,
        seo_description: col.seo_description,
        display_order: col.display_order,
        is_active: !col.is_active,
      });
      await loadAll();
      setSuccess(`Collection "${col.name}" ${!col.is_active ? 'published' : 'hidden'}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDelete = async (col: Collection) => {
    if (!window.confirm(`Delete collection "${col.name}"?`)) return;
    try {
      await deleteAdminCollection(col.id);
      setSuccess(`Collection "${col.name}" deleted.`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl text-white">Collections Manager</h2>
          <p className="text-xs text-neutral-400">
            Manage collection banners, slugs, SEO metadata, and assigned products
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="inline-flex items-center gap-2 bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-neutral-950 hover:bg-neutral-200 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Collection
        </button>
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

      {loading ? (
        <div className="border border-neutral-800 p-10 text-center text-sm text-neutral-400">
          Loading collections...
        </div>
      ) : (
        <div className="space-y-3">
          {collections.map((col) => (
            <div
              key={col.id}
              className="flex flex-col gap-4 border border-neutral-800 bg-neutral-900/50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-4">
                {col.desktop_banner ? (
                  <img
                    src={col.desktop_banner}
                    alt={col.name}
                    className="h-16 w-36 shrink-0 border border-neutral-800 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-36 shrink-0 items-center justify-center border border-neutral-800 text-[10px] text-neutral-500">
                    No Banner
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 text-[10px] uppercase tracking-wider border ${
                        col.is_active
                          ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                          : 'border-neutral-700 bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      {col.is_active ? 'Published' : 'Hidden'}
                    </span>
                    <span className="text-xs text-neutral-400">/collections/{col.slug}</span>
                  </div>
                  <h3 className="mt-1 font-editorial text-xl text-white">{col.name}</h3>
                  <p className="text-xs text-neutral-400">
                    {col.product_count ?? 0} assigned products
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/collections/${col.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="border border-neutral-700 px-3 py-2 text-xs text-neutral-300 hover:border-white hover:text-white"
                >
                  Open
                </a>
                <button
                  type="button"
                  onClick={() => handleToggleActive(col)}
                  className="inline-flex items-center gap-1.5 border border-neutral-700 px-3 py-2 text-xs text-neutral-200 hover:border-white cursor-pointer"
                >
                  {col.is_active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {col.is_active ? 'Hide' : 'Publish'}
                </button>
                <button
                  type="button"
                  onClick={() => openModal(col)}
                  className="inline-flex items-center gap-1.5 border border-neutral-700 px-3 py-2 text-xs text-neutral-200 hover:border-white cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(col)}
                  className="inline-flex items-center gap-1.5 border border-red-500/30 px-3 py-2 text-xs text-red-300 hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden border border-neutral-800 bg-neutral-950 text-neutral-100">
            <div className="flex items-center justify-between border-b border-neutral-800 px-6 py-4">
              <h3 className="font-editorial text-2xl text-white">
                {editing ? `Edit ${editing.name}` : 'Create Collection'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">
                    Collection Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (!editing) {
                        setSlug(
                          e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '-')
                            .replace(/^-|-$/g, '')
                        );
                      }
                    }}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">
                    URL Slug *
                  </label>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block uppercase tracking-wider text-neutral-400">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="border border-neutral-800 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="uppercase tracking-wider text-neutral-400">Desktop Banner</span>
                    <label className="inline-flex items-center gap-1 border border-neutral-700 px-2 py-1 cursor-pointer">
                      <Upload className="h-3 w-3" /> Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleBannerUpload(e, 'desktop')}
                      />
                    </label>
                  </div>
                  {desktopBanner && (
                    <img src={desktopBanner} alt="Desktop banner" className="h-14 w-full object-cover" />
                  )}
                </div>

                <div className="border border-neutral-800 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="uppercase tracking-wider text-neutral-400">Mobile Banner</span>
                    <label className="inline-flex items-center gap-1 border border-neutral-700 px-2 py-1 cursor-pointer">
                      <Upload className="h-3 w-3" /> Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleBannerUpload(e, 'mobile')}
                      />
                    </label>
                  </div>
                  {mobileBanner && (
                    <img src={mobileBanner} alt="Mobile banner" className="h-14 w-full object-cover" />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">
                    SEO Title
                  </label>
                  <input
                    type="text"
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">
                    SEO Description
                  </label>
                  <input
                    type="text"
                    value={seoDescription}
                    onChange={(e) => setSeoDescription(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block uppercase tracking-wider text-neutral-400">
                  Assign Products ({selectedProductIds.length} selected)
                </label>
                <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto border border-neutral-800 p-3 sm:grid-cols-2">
                  {products.map((p) => {
                    const checked = selectedProductIds.includes(p.id);
                    return (
                      <label key={p.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedProductIds((prev) =>
                              checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                            )
                          }
                          className="accent-white"
                        />
                        <span className="truncate text-neutral-200">
                          {p.product_code} — {p.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="accent-white"
                  />
                  Publish collection
                </label>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-white px-6 py-2.5 font-semibold uppercase tracking-wider text-neutral-950 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Collection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
