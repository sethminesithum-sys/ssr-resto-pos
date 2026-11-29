import React, { useState } from 'react';
import { Store, CheckCircle2, ArrowRight, Tag, MessageSquare, Sparkles, ShieldCheck } from 'lucide-react';

const SubscriptionPlans = () => {
  const [promoCode, setPromoCode] = useState('');

  const handleApplyPromo = (e) => {
    e.preventDefault();
    const code = promoCode.trim().toUpperCase();

    if (!code) {
      alert('Please enter a Promo Code!');
      return;
    }

    const isValid = (
      code.startsWith('SSR2026') || 
      code.startsWith('SSR-PROMO') || 
      code.startsWith('SSR-TRIAL')
    );

    if (isValid) {
      const existingUser = JSON.parse(localStorage.getItem('user') || '{}');
      const updatedUser = {
        ...existingUser,
        selectedPlan: '7-Day Trial',
        isTrial: true
      };

      localStorage.setItem('user', JSON.stringify(updatedUser));
      localStorage.setItem('ssr_selected_plan', '7-Day Trial');
      if (!localStorage.getItem('token')) {
        localStorage.setItem('token', 'ssr_trial_token');
      }

      alert('🎉 7-Day Free Trial Activated! Redirecting to Dashboard...');
      window.location.href = '/dashboard';
    } else {
      alert('❌ Invalid Promo Code! Please enter a valid code (e.g. SSR2026-01)');
    }
  };

  const handleSelectPlan = (planName) => {
    const existingUser = JSON.parse(localStorage.getItem('user') || '{}');
    const updatedUser = {
      ...existingUser,
      selectedPlan: planName,
      smsQuota: 595
    };

    localStorage.setItem('user', JSON.stringify(updatedUser));
    localStorage.setItem('ssr_selected_plan', planName);
    localStorage.setItem('ssr_sms_available', '595');
    alert(`🎉 Successfully subscribed to ${planName} plan! Opening Dashboard...`);
    window.location.href = '/dashboard';
  };

  const systemFeatures = [
    'Real-Time Dashboard & Revenue / Net Profit Analytics',
    'Smart Menu & Item Price Management',
    'Fast POS Billing & 80mm Thermal Receipt Printing',
    'Detailed Customer Billing History & Invoice Tracking',
    'Daily Operational Expenses & Financial Reports',
    'Customer Directory & Phone Number Records',
    'Marketing & Promotional Offers SMS Campaigns',
    'Instant Customer Order & Thank-You SMS Alerts',
    'Cloud Backup & 24/7 Priority Technical Support'
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10 font-sans flex flex-col items-center justify-center">
      <div className="max-w-4xl w-full space-y-8">
        
        {/* Header */}
        <div className="text-center space-y-2.5">
          <div className="bg-orange-600/20 w-14 h-14 rounded-2xl flex items-center justify-center mx-auto border border-orange-500/30 text-orange-400 shadow-lg shadow-orange-600/10">
            <Store className="w-7 h-7" />
          </div>
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white">
            SSR Cloud POS — Complete Package
          </h1>
          <p className="text-sm text-slate-400 max-w-xl mx-auto">
            Everything you need to run, track, and grow your restaurant in one fast, all-inclusive cloud system.
          </p>
        </div>

        {/* Promo Code Box */}
        <div className="bg-slate-900/90 border border-slate-800 p-5 rounded-2xl shadow-xl max-w-xl mx-auto space-y-3">
          <h3 className="font-bold text-xs uppercase tracking-wider text-orange-400 flex items-center space-x-2">
            <Tag className="w-4 h-4" />
            <span>Have a Promo / Trial Code? (Optional)</span>
          </h3>
          <form onSubmit={handleApplyPromo} className="flex flex-col sm:flex-row gap-3">
            <input 
              type="text"
              placeholder="E.G. SSR2026-01"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-orange-500 text-slate-100 uppercase font-mono"
            />
            <button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-2.5 rounded-xl text-sm transition-all shadow cursor-pointer"
            >
              Apply & Enter
            </button>
          </form>
        </div>

        {/* Main All-in-One Plan + SMS Bundle Card */}
        <div className="bg-slate-900 border-2 border-orange-500/80 ring-4 ring-orange-500/10 rounded-3xl p-6 md:p-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-5 right-5 bg-orange-600 text-white text-[11px] font-bold px-3.5 py-1 rounded-full uppercase tracking-wider shadow flex items-center space-x-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>All-In-One Business Plan</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            
            {/* Left Side: Pricing & SMS Add-on Highlight */}
            <div className="lg:col-span-5 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-800 pb-6 lg:pb-0 lg:pr-6">
              <div>
                <span className="text-xs bg-orange-600/20 text-orange-400 px-3 py-1 rounded-full uppercase font-bold">
                  Full System Access
                </span>
                <h2 className="text-2xl font-extrabold mt-3 text-white">
                  SSR Resto POS Pro
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Complete cloud POS software with full analytics, thermal billing & customer tools.
                </p>
              </div>

              {/* Main Price: Rs. 3,500 */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4">
                <p className="text-xs text-slate-400 uppercase font-semibold">Monthly System Subscription</p>
                <div className="text-3xl md:text-4xl font-extrabold text-orange-400 font-mono mt-1">
                  Rs. 3,500 <span className="text-xs text-slate-400 font-sans font-normal">/ month</span>
                </div>
              </div>

              {/* SMS Package Box: 595 SMS Available (Rs. 490 removed) */}
              <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-400 uppercase flex items-center space-x-1.5">
                    <MessageSquare className="w-4 h-4" />
                    <span>SMS Gateway Bundle</span>
                  </span>
                  <span className="bg-emerald-500/20 text-emerald-300 text-xs font-extrabold px-2.5 py-0.5 rounded-full font-mono">
                    595 SMS Available
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Send automated customer bill receipts, order updates & promotional offer SMS directly from your POS.
                </p>
              </div>

              <button 
                onClick={() => handleSelectPlan('SSR Resto POS Pro (Rs. 3,500 + 595 SMS)')}
                className="w-full py-3.5 rounded-xl font-bold text-sm transition-all shadow-lg shadow-orange-600/25 bg-orange-600 hover:bg-orange-500 text-white flex items-center justify-center space-x-2 cursor-pointer"
              >
                <span>Activate Plan & Open Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center justify-center space-x-2 text-[11px] text-slate-400">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Instant activation • No hidden setup fees</span>
              </div>
            </div>

            {/* Right Side: All System Features */}
            <div className="lg:col-span-7 space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                Included System Features
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {systemFeatures.map((feature, idx) => (
                  <div
                    key={idx}
                    className="flex items-start space-x-2.5 bg-slate-950/60 border border-slate-800/80 p-3 rounded-xl"
                  >
                    <CheckCircle2 className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                    <span className="text-xs text-slate-200 leading-snug">{feature}</span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};

export default SubscriptionPlans;