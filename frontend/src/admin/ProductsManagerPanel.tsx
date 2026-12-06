import {
  ArrowLeft,
  ArrowRight,
  Edit3,
  FileCheck2,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  createAdminProduct,
  deleteAdminProduct,
  fetchAdminCategories,
  fetchAdminCollections,
  fetchAdminProducts,
  fetchAdminSizes,
  fetchProductImportReport,
  updateAdminProduct,
  uploadProductImage,
} from '../services/api';
import type { CategoryRef, Collection, Product, ProductImportReport } from '../types/hero';

interface EditableColor {
  name: string;
  hex: string;
  is_active: boolean;
  images: {
    image_url: string;
    alt_text: string;
    display_order: number;
    is_primary: boolean;
  }[];
}

interface EditableVariant {
  color_name: string;
  size_name: string;
  sku: string;
  regular_price: number;
  sale_price: string;
  stock_quantity: number;
  is_active: boolean;
}

const AVAILABLE_BADGES = ['NEW', 'BESTSELLER', 'LIMITED EDITION', 'EXCLUSIVE', 'LOW STOCK'];

export function ProductsManagerPanel() {
  const [products, setProducts] = useState<Product[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [categories, setCategories] = useState<CategoryRef[]>([]);
  const [allSizes, setAllSizes] = useState<{ id: number; name: string }[]>([]);
  const [importReport, setImportReport] = useState<ProductImportReport | null>(null);
  const [showReport, setShowReport] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [editing, setEditing] = useState<Product | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [productCode, setProductCode] = useState('');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [fabric, setFabric] = useState('');
  const [careInstructions, setCareInstructions] = useState('');
  const [fitNotes, setFitNotes] = useState('');
  const [primaryCategoryId, setPrimaryCategoryId] = useState<number | null>(null);
  const [subcategoryId, setSubcategoryId] = useState<number | null>(null);
  const [productType, setProductType] = useState('3 Piece');
  const [basePrice, setBasePrice] = useState(7500);
  const [badges, setBadges] = useState<string[]>([]);
  const [isNewArrival, setIsNewArrival] = useState(false);
  const [isFeatured, setIsFeatured] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [collectionIds, setCollectionIds] = useState<number[]>([]);

  const [colors, setColors] = useState<EditableColor[]>([]);
  const [activeColorIdx, setActiveColorIdx] = useState(0);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#8B1E24');

  const [selectedSizes, setSelectedSizes] = useState<string[]>(['S', 'M', 'L', 'XL']);
  const [variants, setVariants] = useState<EditableVariant[]>([]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [prods, cols, cats, sz] = await Promise.all([
        fetchAdminProducts(),
        fetchAdminCollections(),
        fetchAdminCategories(),
        fetchAdminSizes(),
      ]);
      setProducts(prods);
      setCollections(cols);
      setCategories(cats);
      setAllSizes(sz);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleOpenReport = async () => {
    try {
      const report = await fetchProductImportReport();
      setImportReport(report);
      setShowReport(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load import report.');
    }
  };

  const openModal = (prod: Product | null) => {
    setEditing(prod);
    setActiveColorIdx(0);
    if (prod) {
      setProductCode(prod.product_code);
      setName(prod.name);
      setSlug(prod.slug);
      setSubtitle(prod.subtitle);
      setDescription(prod.description);
      setFabric(prod.fabric || '');
      setCareInstructions(prod.care_instructions || '');
      setFitNotes(prod.fit_notes || '');
      setPrimaryCategoryId(prod.primary_category?.id ?? null);
      setSubcategoryId(prod.subcategory?.id ?? null);
      setProductType(prod.product_type);
      setBasePrice(prod.price);
      setBadges(prod.badges.filter((b) => b !== 'SALE' && b !== 'OUT OF STOCK'));
      setIsNewArrival(prod.is_new_arrival);
      setIsFeatured(prod.is_featured);
      setIsActive(prod.is_active);
      setCollectionIds(prod.collection_ids || []);

      const mappedColors: EditableColor[] = prod.colors.map((c) => ({
        name: c.name,
        hex: c.hex,
        is_active: c.is_active,
        images: c.images.map((im, idx) => ({
          image_url: im.image_url,
          alt_text: im.alt_text,
          display_order: idx,
          is_primary: im.is_primary,
        })),
      }));
      setColors(mappedColors);
      setSelectedSizes(prod.sizes.length > 0 ? prod.sizes : ['S', 'M', 'L']);

      const colorById = new Map(prod.colors.map((c) => [c.id, c.name]));
      setVariants(
        prod.variants.map((v) => ({
          color_name: colorById.get(v.color_id) || '',
          size_name: v.size_name,
          sku: v.sku,
          regular_price: v.regular_price,
          sale_price: v.sale_price !== null ? String(v.sale_price) : '',
          stock_quantity: v.stock_quantity,
          is_active: v.is_active,
        }))
      );
    } else {
      const nextCode = `PRO-${String(products.length + 1).padStart(2, '0')}`;
      setProductCode(nextCode);
      setName('');
      setSlug('');
      setSubtitle('READY TO WEAR');
      setDescription('');
      setFabric('');
      setCareInstructions('');
      setFitNotes('');
      const womenCat = categories.find((c) => c.slug === 'women');
      setPrimaryCategoryId(womenCat?.id ?? null);
      setSubcategoryId(null);
      setProductType('3 Piece');
      setBasePrice(7500);
      setBadges(['NEW']);
      setIsNewArrival(true);
      setIsFeatured(false);
      setIsActive(true);
      setCollectionIds([]);
      setColors([{ name: 'Ivory', hex: '#F3EFE6', is_active: true, images: [] }]);
      setSelectedSizes(['S', 'M', 'L', 'XL']);
      setVariants([
        { color_name: 'Ivory', size_name: 'S', sku: `${nextCode}-IVO-S`, regular_price: 7500, sale_price: '', stock_quantity: 10, is_active: true },
        { color_name: 'Ivory', size_name: 'M', sku: `${nextCode}-IVO-M`, regular_price: 7500, sale_price: '', stock_quantity: 10, is_active: true },
        { color_name: 'Ivory', size_name: 'L', sku: `${nextCode}-IVO-L`, regular_price: 7700, sale_price: '', stock_quantity: 8, is_active: true },
        { color_name: 'Ivory', size_name: 'XL', sku: `${nextCode}-IVO-XL`, regular_price: 7900, sale_price: '', stock_quantity: 6, is_active: true },
      ]);
    }
    setModalOpen(true);
  };

  const syncVariantsForMatrix = (nextColors: EditableColor[], nextSizes: string[]) => {
    setVariants((prev) => {
      const next: EditableVariant[] = [];
      for (const col of nextColors) {
        for (const sizeName of nextSizes) {
          const existing = prev.find(
            (v) =>
              v.color_name.toLowerCase() === col.name.toLowerCase() &&
              v.size_name.toLowerCase() === sizeName.toLowerCase()
          );
          if (existing) {
            next.push(existing);
          } else {
            const sku = `${productCode || 'PRO'}-${col.name
              .replace(/[^A-Z0-9]/gi, '')
              .slice(0, 3)
              .toUpperCase()}-${sizeName.toUpperCase()}`;
            next.push({
              color_name: col.name,
              size_name: sizeName,
              sku,
              regular_price: basePrice,
              sale_price: '',
              stock_quantity: 10,
              is_active: true,
            });
          }
        }
      }
      return next;
    });
  };

  const handleAddColor = () => {
    if (!newColorName.trim()) return;
    if (colors.some((c) => c.name.toLowerCase() === newColorName.trim().toLowerCase())) return;
    const nextColors = [
      ...colors,
      { name: newColorName.trim(), hex: newColorHex, is_active: true, images: [] },
    ];
    setColors(nextColors);
    setActiveColorIdx(nextColors.length - 1);
    setNewColorName('');
    syncVariantsForMatrix(nextColors, selectedSizes);
  };

  const handleColorImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    colorIdx: number
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      for (const file of Array.from(files)) {
        const res = await uploadProductImage(file);
        setColors((prev) =>
          prev.map((col, idx) =>
            idx === colorIdx
              ? {
                  ...col,
                  images: [
                    ...col.images,
                    {
                      image_url: res.url,
                      alt_text: `${name || productCode} — ${col.name}`,
                      display_order: col.images.length,
                      is_primary: col.images.length === 0,
                    },
                  ],
                }
              : col
          )
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      e.target.value = '';
    }
  };

  const moveColorImage = (colorIdx: number, imgIdx: number, dir: -1 | 1) => {
    setColors((prev) =>
      prev.map((col, cIdx) => {
        if (cIdx !== colorIdx) return col;
        const target = imgIdx + dir;
        if (target < 0 || target >= col.images.length) return col;
        const nextImgs = [...col.images];
        const [moved] = nextImgs.splice(imgIdx, 1);
        nextImgs.splice(target, 0, moved);
        return { ...col, images: nextImgs.map((im, i) => ({ ...im, display_order: i })) };
      })
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (colors.length === 0 || colors.every((c) => c.images.length === 0)) {
      setError('Please add at least one color with product images.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const primaryCatObj = categories.find((c) => c.id === primaryCategoryId);
      const payload = {
        product_code: productCode.trim(),
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        subtitle: subtitle.trim(),
        description: description.trim(),
        fabric: fabric.trim(),
        care_instructions: careInstructions.trim(),
        fit_notes: fitNotes.trim(),
        category: primaryCatObj?.name || 'Women',
        product_type: productType.trim(),
        primary_category_id: primaryCategoryId,
        subcategory_id: subcategoryId,
        price: Number(basePrice),
        compare_at_price: null,
        badges,
        is_new_arrival: isNewArrival,
        colors,
        sizes: selectedSizes,
        variants: variants.map((v) => ({
          ...v,
          regular_price: Number(v.regular_price),
          sale_price: v.sale_price.trim() ? Number(v.sale_price) : null,
          stock_quantity: Number(v.stock_quantity),
        })),
        stock_quantity: variants.reduce((s, v) => s + (v.is_active ? Number(v.stock_quantity) : 0), 0),
        is_in_stock: variants.some((v) => v.is_active && Number(v.stock_quantity) > 0),
        is_featured: isFeatured,
        is_active: isActive,
        collection_ids: collectionIds,
      };

      if (editing) {
        await updateAdminProduct(editing.id, payload);
        setSuccess(`Product "${payload.name}" updated.`);
      } else {
        await createAdminProduct(payload);
        setSuccess(`Product "${payload.name}" created.`);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Product) => {
    if (!window.confirm(`Delete product "${p.name}"?`)) return;
    try {
      await deleteAdminProduct(p.id);
      setSuccess(`Product "${p.name}" deleted.`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const parentCategories = categories.filter((c) => c.parent_id === null);
  const subCategories = categories.filter((c) => c.parent_id === primaryCategoryId);
  const currentColor = colors[activeColorIdx] || colors[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl text-white">Products, Color Galleries &amp; Variants</h2>
          <p className="text-xs text-neutral-400">
            Manage Men/Women categories, per-color image galleries, size-wise pricing, and stock
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleOpenReport}
            className="inline-flex items-center gap-2 border border-neutral-700 px-4 py-2.5 text-xs uppercase tracking-[0.15em] text-neutral-200 hover:border-white cursor-pointer"
          >
            <FileCheck2 className="h-4 w-4" />
            Image Grouping Report
          </button>
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex items-center gap-2 bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-neutral-950 hover:bg-neutral-200 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        </div>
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
          Loading products...
        </div>
      ) : (
        <div className="space-y-3">
          {products.map((p) => (
            <div
              key={p.id}
              className="flex flex-col gap-4 border border-neutral-800 bg-neutral-900/50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-4">
                {p.images[0] && (
                  <img
                    src={p.images[0].image_url}
                    alt={p.name}
                    className="h-20 w-14 shrink-0 border border-neutral-800 object-cover"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="border border-neutral-700 bg-neutral-950 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-neutral-300">
                      {p.product_code}
                    </span>
                    <span className="text-[11px] text-neutral-400">
                      {p.colors.length} colors · {p.variants.length} variants
                    </span>
                    <span
                      className={`text-[10px] uppercase tracking-wider ${
                        p.is_in_stock ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {p.is_in_stock ? `In Stock (${p.stock_quantity})` : 'Out of Stock'}
                    </span>
                  </div>
                  <h3 className="mt-1 font-editorial text-xl text-white">{p.name}</h3>
                  <p className="text-xs text-neutral-400">
                    From PKR {p.price.toLocaleString()} · {p.primary_category?.name || p.category}
                    {p.subcategory ? ` / ${p.subcategory.name}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`/products/${p.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="border border-neutral-700 px-3 py-2 text-xs text-neutral-300 hover:border-white hover:text-white"
                >
                  View
                </a>
                <button
                  type="button"
                  onClick={() => openModal(p)}
                  className="inline-flex items-center gap-1.5 border border-neutral-700 px-3 py-2 text-xs text-neutral-200 hover:border-white cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Variants
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p)}
                  className="inline-flex items-center gap-1.5 border border-red-500/30 px-3 py-2 text-xs text-red-300 hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Import Report Modal */}
      {showReport && importReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden border border-neutral-800 bg-neutral-950 text-neutral-100">
            <div className="flex items-center justify-between border-b border-neutral-800 px-6 py-4">
              <h3 className="font-editorial text-2xl text-white">Product Image Grouping Report</h3>
              <button
                type="button"
                onClick={() => setShowReport(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 overflow-y-auto p-6 text-xs">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="border border-neutral-800 p-3">
                  <p className="text-neutral-400">Scanned Files</p>
                  <p className="mt-1 text-xl font-semibold text-white">{importReport.totalFilesScanned}</p>
                </div>
                <div className="border border-neutral-800 p-3">
                  <p className="text-neutral-400">Products Grouped</p>
                  <p className="mt-1 text-xl font-semibold text-emerald-400">{importReport.totalProductsIdentified}</p>
                </div>
                <div className="border border-neutral-800 p-3">
                  <p className="text-neutral-400">Unmatched Files</p>
                  <p className="mt-1 text-xl font-semibold text-white">{importReport.unmatchedFiles.length}</p>
                </div>
              </div>
              <div className="space-y-2">
                {importReport.groups.map((g) => (
                  <div key={g.productCode} className="border border-neutral-800 p-3">
                    <p className="font-semibold text-white">
                      {g.productCode} ({g.images.length} images)
                    </p>
                    <p className="mt-1 text-neutral-400">
                      {g.images.map((i) => i.originalFilename).join(' → ')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Variant Matrix Product Editor Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-xs">
          <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden border border-neutral-800 bg-neutral-950 text-neutral-100">
            <div className="flex items-center justify-between border-b border-neutral-800 px-6 py-4">
              <h3 className="font-editorial text-2xl text-white">
                {editing ? `Edit ${editing.product_code} — Variants & Galleries` : 'Create Product & Variants'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 overflow-y-auto p-6 text-xs">
              {/* Step 1 & 2: Basic Info + Men/Women Category */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Product Code *</label>
                  <input
                    type="text"
                    required
                    value={productCode}
                    onChange={(e) => setProductCode(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Product Name *</label>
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
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Slug *</label>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Men / Women *</label>
                  <select
                    value={primaryCategoryId ?? ''}
                    onChange={(e) => {
                      setPrimaryCategoryId(e.target.value ? Number(e.target.value) : null);
                      setSubcategoryId(null);
                    }}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  >
                    <option value="">Select</option>
                    {parentCategories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Subcategory</label>
                  <select
                    value={subcategoryId ?? ''}
                    onChange={(e) => setSubcategoryId(e.target.value ? Number(e.target.value) : null)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  >
                    <option value="">Select</option>
                    {subCategories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Product Type</label>
                  <input
                    type="text"
                    value={productType}
                    onChange={(e) => setProductType(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Default Base Price</label>
                  <input
                    type="number"
                    value={basePrice}
                    onChange={(e) => setBasePrice(Number(e.target.value))}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Subtitle</label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Description</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Fabric / Material</label>
                  <input
                    type="text"
                    value={fabric}
                    onChange={(e) => setFabric(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Care Instructions</label>
                  <input
                    type="text"
                    value={careInstructions}
                    onChange={(e) => setCareInstructions(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block uppercase tracking-wider text-neutral-400">Size &amp; Fit Notes</label>
                  <input
                    type="text"
                    value={fitNotes}
                    onChange={(e) => setFitNotes(e.target.value)}
                    className="w-full border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              {/* Step 4 & 5: Color Variants + Separate Per-Color Image Galleries */}
              <div className="border border-neutral-800 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-semibold uppercase tracking-wider text-white">
                    Color Variants &amp; Per-Color Image Galleries
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="New Color (e.g. Crimson)"
                      value={newColorName}
                      onChange={(e) => setNewColorName(e.target.value)}
                      className="border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-white"
                    />
                    <input
                      type="color"
                      value={newColorHex}
                      onChange={(e) => setNewColorHex(e.target.value)}
                      className="h-8 w-8 cursor-pointer border border-neutral-700 bg-neutral-900"
                    />
                    <button
                      type="button"
                      onClick={handleAddColor}
                      className="border border-neutral-600 bg-neutral-800 px-3 py-1.5 text-white hover:bg-neutral-700 cursor-pointer"
                    >
                      + Add Color
                    </button>
                  </div>
                </div>

                {/* Color Tabs */}
                <div className="flex flex-wrap gap-2">
                  {colors.map((c, idx) => (
                    <button
                      key={`${c.name}-${idx}`}
                      type="button"
                      onClick={() => setActiveColorIdx(idx)}
                      className={`inline-flex items-center gap-2 border px-3 py-1.5 cursor-pointer ${
                        activeColorIdx === idx
                          ? 'border-white bg-white text-neutral-950 font-semibold'
                          : 'border-neutral-700 bg-neutral-900 text-neutral-200'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/20"
                        style={{ backgroundColor: c.hex }}
                      />
                      {c.name} ({c.images.length})
                    </button>
                  ))}
                </div>

                {/* Active Color's Image Gallery */}
                {currentColor && (
                  <div className="border border-neutral-800 bg-neutral-900/40 p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-300">
                        Gallery for <strong>{currentColor.name}</strong> ({currentColor.images.length} images)
                      </span>
                      <label className="inline-flex items-center gap-1.5 border border-neutral-700 bg-neutral-800 px-3 py-1.5 cursor-pointer hover:bg-neutral-700">
                        <Upload className="h-3.5 w-3.5" /> Upload {currentColor.name} Images
                        <input
                          type="file"
                          multiple
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleColorImageUpload(e, activeColorIdx)}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      {currentColor.images.map((img, iIdx) => (
                        <div key={`${img.image_url}-${iIdx}`} className="border border-neutral-800 p-2 space-y-2">
                          <img src={img.image_url} alt={img.alt_text} className="aspect-[2/3] w-full object-cover" />
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => moveColorImage(activeColorIdx, iIdx, -1)}
                              disabled={iIdx === 0}
                              className="p-1 text-neutral-400 hover:text-white disabled:opacity-25 cursor-pointer"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setColors((prev) =>
                                  prev.map((c, cIdx) =>
                                    cIdx === activeColorIdx
                                      ? {
                                          ...c,
                                          images: c.images.map((im, k) => ({
                                            ...im,
                                            is_primary: k === iIdx,
                                          })),
                                        }
                                      : c
                                  )
                                )
                              }
                              className={`p-1 cursor-pointer ${
                                img.is_primary ? 'text-amber-400' : 'text-neutral-500 hover:text-white'
                              }`}
                            >
                              <Star className="h-3.5 w-3.5 fill-current" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveColorImage(activeColorIdx, iIdx, 1)}
                              disabled={iIdx === currentColor.images.length - 1}
                              className="p-1 text-neutral-400 hover:text-white disabled:opacity-25 cursor-pointer"
                            >
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setColors((prev) =>
                                  prev.map((c, cIdx) =>
                                    cIdx === activeColorIdx
                                      ? { ...c, images: c.images.filter((_, k) => k !== iIdx) }
                                      : c
                                  )
                                )
                              }
                              className="p-1 text-red-400 hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Step 6, 7, 8: Sizes + Individual Color-Size Variant Matrix */}
              <div className="border border-neutral-800 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-semibold uppercase tracking-wider text-white">
                    Size-Wise Pricing &amp; Inventory Matrix
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {allSizes.map((s) => {
                      const active = selectedSizes.includes(s.name);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            const nextSizes = active
                              ? selectedSizes.filter((x) => x !== s.name)
                              : [...selectedSizes, s.name];
                            setSelectedSizes(nextSizes);
                            syncVariantsForMatrix(colors, nextSizes);
                          }}
                          className={`border px-2.5 py-1 cursor-pointer ${
                            active
                              ? 'border-white bg-white text-neutral-950 font-semibold'
                              : 'border-neutral-700 text-neutral-400'
                          }`}
                        >
                          {s.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-neutral-800 text-[10px] uppercase tracking-wider text-neutral-400">
                        <th className="py-2 pr-3">Color</th>
                        <th className="py-2 pr-3">Size</th>
                        <th className="py-2 pr-3">SKU</th>
                        <th className="py-2 pr-3">Regular (PKR)</th>
                        <th className="py-2 pr-3">Sale (PKR)</th>
                        <th className="py-2 pr-3">Stock</th>
                        <th className="py-2">Active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/70">
                      {variants.map((v, vIdx) => (
                        <tr key={`${v.color_name}-${v.size_name}`}>
                          <td className="py-2 pr-3 text-neutral-200">{v.color_name}</td>
                          <td className="py-2 pr-3 font-semibold text-white">{v.size_name}</td>
                          <td className="py-2 pr-3">
                            <input
                              type="text"
                              value={v.sku}
                              onChange={(e) => {
                                const next = [...variants];
                                next[vIdx] = { ...v, sku: e.target.value };
                                setVariants(next);
                              }}
                              className="w-32 border border-neutral-800 bg-neutral-900 px-2 py-1 text-white"
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <input
                              type="number"
                              value={v.regular_price}
                              onChange={(e) => {
                                const next = [...variants];
                                next[vIdx] = { ...v, regular_price: Number(e.target.value) };
                                setVariants(next);
                              }}
                              className="w-24 border border-neutral-800 bg-neutral-900 px-2 py-1 text-white"
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <input
                              type="number"
                              placeholder="—"
                              value={v.sale_price}
                              onChange={(e) => {
                                const next = [...variants];
                                next[vIdx] = { ...v, sale_price: e.target.value };
                                setVariants(next);
                              }}
                              className="w-24 border border-neutral-800 bg-neutral-900 px-2 py-1 text-white"
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <input
                              type="number"
                              value={v.stock_quantity}
                              onChange={(e) => {
                                const next = [...variants];
                                next[vIdx] = { ...v, stock_quantity: Number(e.target.value) };
                                setVariants(next);
                              }}
                              className="w-16 border border-neutral-800 bg-neutral-900 px-2 py-1 text-white"
                            />
                          </td>
                          <td className="py-2">
                            <input
                              type="checkbox"
                              checked={v.is_active}
                              onChange={(e) => {
                                const next = [...variants];
                                next[vIdx] = { ...v, is_active: e.target.checked };
                                setVariants(next);
                              }}
                              className="accent-white"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Badges & Collections */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="border border-neutral-800 p-3 space-y-2">
                  <span className="uppercase tracking-wider text-neutral-400">Promotional Badges</span>
                  <div className="flex flex-wrap gap-2">
                    {AVAILABLE_BADGES.map((b) => {
                      const active = badges.includes(b);
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() =>
                            setBadges((prev) =>
                              active ? prev.filter((x) => x !== b) : [...prev, b]
                            )
                          }
                          className={`border px-2.5 py-1 cursor-pointer ${
                            active
                              ? 'border-white bg-white text-neutral-950 font-semibold'
                              : 'border-neutral-700 text-neutral-300'
                          }`}
                        >
                          {b}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border border-neutral-800 p-3 space-y-2">
                  <span className="uppercase tracking-wider text-neutral-400">Assign to Collections</span>
                  <div className="flex flex-wrap gap-3">
                    {collections.map((c) => {
                      const checked = collectionIds.includes(c.id);
                      return (
                        <label key={c.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCollectionIds((prev) =>
                                checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                              )
                            }
                            className="accent-white"
                          />
                          <span>{c.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isNewArrival}
                      onChange={(e) => setIsNewArrival(e.target.checked)}
                      className="accent-white"
                    />
                    New Arrival
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                      className="accent-white"
                    />
                    Featured
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="accent-white"
                    />
                    Published
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="bg-white px-6 py-2.5 font-semibold uppercase tracking-wider text-neutral-950 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Product & Variants'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
