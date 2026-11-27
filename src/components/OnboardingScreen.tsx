import React, { useState } from 'react';
import { Loader2, LogOut, Store, AlertTriangle } from 'lucide-react';
import type { AppLanguage, ShopType } from '../types/ledger';
import { BrandMark } from './BrandMark';

interface OnboardingScreenProps {
  initialOwnerName: string;
  initialPhone: string;
  userEmail: string;
  onComplete: (data: {
    shopName: string;
    ownerName: string;
    phone: string;
    shopType: ShopType;
    preferredLanguage: AppLanguage;
    address: string;
  }) => Promise<void>;
  onLogout: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  initialOwnerName,
  initialPhone,
  userEmail,
  onComplete,
  onLogout,
}) => {
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState(initialOwnerName || '');
  const [phone, setPhone] = useState(initialPhone || '');
  const [shopType, setShopType] = useState<ShopType>('grocery');
  const [preferredLanguage, setPreferredLanguage] = useState<AppLanguage>('en-IN');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!shopName.trim()) {
      setErrorMsg('Please enter your shop name.');
      return;
    }
    if (!ownerName.trim()) {
      setErrorMsg("Please enter the shop owner's name.");
      return;
    }
    setSaving(true);
    try {
      await onComplete({
        shopName,
        ownerName,
        phone,
        shopType,
        preferredLanguage,
        address,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save shop setup.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--dd-bg)] text-[var(--dd-text)] px-4 py-10 sm:px-6 flex flex-col justify-center">
      <div className="w-full max-w-lg mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandMark size={42} />
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight">Set Up Your Shop</h1>
              <p className="text-xs text-[var(--dd-text-muted)]">
                Signed in as {userEmail}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[42px] px-3.5 rounded-2xl border border-[var(--dd-border)] bg-[var(--dd-surface)] text-xs font-medium text-[var(--dd-text-muted)] inline-flex items-center gap-1.5 hover:text-[var(--dd-text)] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 sm:p-8 space-y-5 shadow-[0_6px_28px_rgba(31,30,36,0.05)]"
        >
          <div className="flex items-start gap-3 pb-4 border-b border-[var(--dd-border)]">
            <div className="w-10 h-10 rounded-2xl bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Tell Dukaan Dost about your shop</h2>
              <p className="text-xs text-[var(--dd-text-muted)] mt-0.5 leading-relaxed">
                This personalizes your multilingual voice assistant and isolates your shop data.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 p-3.5 rounded-2xl bg-[var(--dd-error-soft)] text-[var(--dd-error)] text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1.5">
                Shop Name *
              </label>
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="e.g. Sri Murugan Kirana"
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1.5">
                Shop Owner's Name *
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Karthik Rajan"
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1.5">
                Shop Type
              </label>
              <select
                value={shopType}
                onChange={(e) => setShopType(e.target.value as ShopType)}
                className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
              >
                <option value="grocery">Grocery / Kirana</option>
                <option value="retail">Retail Store</option>
                <option value="vegetables">Vegetables & Fruits</option>
                <option value="other">Other Small Business</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-2">
              Preferred Language (Auto-detect enabled by default)
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { code: 'ta-IN', label: 'தமிழ்', sub: 'Tamil' },
                  { code: 'hi-IN', label: 'हिन्दी', sub: 'Hindi' },
                  { code: 'en-IN', label: 'English', sub: 'India' },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setPreferredLanguage(lang.code)}
                  className={`min-h-[60px] p-2.5 rounded-2xl border text-center transition-all cursor-pointer ${
                    preferredLanguage === lang.code
                      ? 'bg-[var(--dd-accent-soft)] border-[var(--dd-accent)] text-[var(--dd-accent-ink)]'
                      : 'bg-[var(--dd-bg)] border-[var(--dd-border)] text-[var(--dd-text)]'
                  }`}
                >
                  <div className="text-sm font-semibold">{lang.label}</div>
                  <div className="text-[11px] opacity-80">{lang.sub}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1.5">
              Shop Address (Optional)
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. 14 Gandhi Road, Madurai"
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[50px] rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold hover:bg-[var(--dd-accent-hover)] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Continue</span>
          </button>
        </form>
      </div>
    </div>
  );
};
