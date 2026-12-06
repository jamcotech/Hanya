import { LayoutGrid, Menu, Search, ShoppingBag, ShoppingCart, Truck, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchPublicCollections, searchPublicProducts } from '../services/api';
import type { Collection, Product } from '../types/hero';

interface CollectionHeaderProps {
  logoUrl?: string;
  wishlistCount?: number;
  bagCount?: number;
  onOpenBag?: () => void;
}

export function CollectionHeader({
  logoUrl = '/uploads/logos/hania-logo-transparent.png',
  bagCount = 0,
  onOpenBag,
}: CollectionHeaderProps) {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackOrderId, setTrackOrderId] = useState('');
  const [trackMsg, setTrackMsg] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    fetchPublicCollections()
      .then(setCollections)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setSearching(true);
      searchPublicProducts(trimmed)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query, searchOpen]);

  return (
    <>
      <header className="w-full border-b border-neutral-200 bg-white text-neutral-900">
        {/* Top Header Row (SAYA-inspired: Left Menu, Center Logo, Right Icons) */}
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open Shop Menu"
              className="flex h-10 w-10 items-center justify-center text-neutral-800 hover:text-black cursor-pointer"
            >
              <Menu className="h-5 w-5 stroke-[1.6]" />
            </button>
          </div>

          <Link to="/" aria-label="Hania Clothing Co. Home" className="flex items-center">
            <img
              src={logoUrl}
              alt="Hania Clothing Co."
              className="h-11 sm:h-12 w-auto object-contain"
            />
          </Link>

          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search products"
              className="flex h-10 w-10 items-center justify-center text-neutral-800 hover:text-black cursor-pointer"
            >
              <Search className="h-4 w-4 sm:h-[18px] sm:w-[18px] stroke-[1.6]" />
            </button>

            <Link
              to="/admin"
              aria-label="Account"
              className="hidden sm:flex h-10 w-10 items-center justify-center text-neutral-800 hover:text-black"
            >
              <User className="h-[18px] w-[18px] stroke-[1.6]" />
            </Link>

            <button
              type="button"
              onClick={onOpenBag}
              aria-label={`Shopping bag (${bagCount})`}
              className="relative flex h-10 w-10 items-center justify-center text-neutral-800 hover:text-black cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4 sm:h-[18px] sm:w-[18px] stroke-[1.6]" />
              {bagCount > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-neutral-900 text-[9px] font-semibold text-white">
                  {bagCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Secondary Centered Collections Navigation Bar (Desktop) */}
        {collections.length > 0 && (
          <nav
            aria-label="Collections Navigation"
            className="hidden border-t border-neutral-100 bg-white md:block"
          >
            <div className="mx-auto flex max-w-7xl items-center justify-center gap-7 px-6 py-2.5">
              {collections.map((col) => (
                <Link
                  key={col.id}
                  to={`/collections/${col.slug}`}
                  className="text-[11px] font-medium uppercase tracking-[0.2em] text-neutral-700 transition-colors hover:text-black"
                >
                  {col.name}
                </Link>
              ))}
            </div>
          </nav>
        )}

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-neutral-200 bg-neutral-50 px-4 py-4 sm:px-8">
            <div className="mx-auto max-w-2xl">
              <div className="flex items-center border border-neutral-300 bg-white px-3.5 py-2">
                <Search className="mr-2.5 h-4 w-4 text-neutral-400" />
                <input
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search collections, ensembles, SKU..."
                  className="w-full text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setQuery('');
                  }}
                  aria-label="Close search"
                  className="ml-2 text-neutral-400 hover:text-neutral-900 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {query.trim() && (
                <div className="mt-2 max-h-72 overflow-y-auto border border-neutral-200 bg-white shadow-lg">
                  {searching ? (
                    <p className="p-4 text-xs text-neutral-500">Searching...</p>
                  ) : results.length === 0 ? (
                    <p className="p-4 text-xs text-neutral-500">No matching products found.</p>
                  ) : (
                    <ul className="divide-y divide-neutral-100">
                      {results.map((p) => (
                        <li key={p.id}>
                          <Link
                            to={`/products/${p.slug}`}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center gap-3 p-3 hover:bg-neutral-50"
                          >
                            {p.images[0] && (
                              <img
                                src={p.images[0].image_url}
                                alt={p.name}
                                className="h-12 w-9 object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium text-neutral-900">
                                {p.name}
                              </p>
                              <p className="text-[11px] text-neutral-500">
                                PKR {p.price.toLocaleString()}
                              </p>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Left Slide-Out Shop Menu Drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMenuOpen(false)}
          />
          <aside
            aria-label="Shop Menu"
            className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col bg-white text-neutral-900 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <span className="font-editorial text-lg tracking-[0.2em] uppercase">
                Shop Menu
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close Shop Menu"
                className="p-1 text-neutral-500 hover:text-black cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-6 py-6">
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-neutral-400">
                Collections
              </p>
              <ul className="space-y-1">
                {collections.map((col) => (
                  <li key={col.id}>
                    <Link
                      to={`/collections/${col.slug}`}
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center justify-between py-2.5 text-sm font-medium text-neutral-800 hover:text-black border-b border-neutral-100"
                    >
                      <span>{col.name}</span>
                      {col.product_count !== undefined && (
                        <span className="text-xs text-neutral-400">{col.product_count}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>

              <div className="mt-8 space-y-2 border-t border-neutral-200 pt-6 text-xs uppercase tracking-[0.18em] text-neutral-600">
                <Link
                  to="/"
                  onClick={() => setMenuOpen(false)}
                  className="block py-2 hover:text-black"
                >
                  Home Showcase
                </Link>
                <Link
                  to="/admin"
                  onClick={() => setMenuOpen(false)}
                  className="block py-2 hover:text-black"
                >
                  Admin Portal
                </Link>
              </div>
            </nav>
          </aside>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (SAYA-inspired: Collections, Track Order, Cart, Account, Search) */}
      <nav
        aria-label="Mobile Quick Navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-neutral-200 bg-white/95 py-1.5 text-neutral-800 backdrop-blur-xs md:hidden"
      >
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium hover:text-black cursor-pointer"
        >
          <LayoutGrid className="h-4 w-4 stroke-[1.7]" />
          <span>Collections</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTrackOpen(true);
            setTrackMsg(null);
          }}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium hover:text-black cursor-pointer"
        >
          <Truck className="h-4 w-4 stroke-[1.7]" />
          <span>Track Order</span>
        </button>

        <button
          type="button"
          onClick={onOpenBag}
          className="relative flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium hover:text-black cursor-pointer"
        >
          <span className="relative">
            <ShoppingCart className="h-4 w-4 stroke-[1.7]" />
            {bagCount > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-neutral-900 text-[9px] font-semibold text-white">
                {bagCount}
              </span>
            )}
          </span>
          <span>Cart</span>
        </button>

        <Link
          to="/admin"
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium hover:text-black"
        >
          <User className="h-4 w-4 stroke-[1.7]" />
          <span>Account</span>
        </Link>

        <button
          type="button"
          onClick={() => {
            setSearchOpen(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium hover:text-black cursor-pointer"
        >
          <Search className="h-4 w-4 stroke-[1.7]" />
          <span>Search</span>
        </button>
      </nav>

      {/* Track Order Quick Lookup Modal */}
      {trackOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white p-6 text-neutral-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h3 className="font-editorial text-xl">Track Your Order</h3>
              <button
                type="button"
                onClick={() => setTrackOpen(false)}
                className="text-neutral-500 hover:text-black cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!trackOrderId.trim()) return;
                setTrackMsg(
                  `Order tracking for "${trackOrderId.trim()}" will connect once checkout & dispatch are enabled in the next phase.`
                );
              }}
              className="mt-4 space-y-3 text-xs"
            >
              <input
                type="text"
                required
                value={trackOrderId}
                onChange={(e) => setTrackOrderId(e.target.value)}
                placeholder="Enter Order ID (e.g. HC-1042)"
                className="w-full border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
              />
              <button
                type="submit"
                className="w-full bg-neutral-950 py-2.5 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
              >
                Track Order
              </button>
              {trackMsg && <p className="text-neutral-600">{trackMsg}</p>}
            </form>
          </div>
        </div>
      )}
    </>
  );
}
