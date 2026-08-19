import React, { useState, useEffect } from "react";
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  signOut, 
  GoogleAuthProvider
} from "firebase/auth";
import { 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  collection,
  serverTimestamp
} from "firebase/firestore";
import { auth, db } from "./firebase";
import AdminPanel from "./components/AdminPanel";
import UserChat from "./components/UserChat";
import { 
  ShieldCheck, 
  RotateCw, 
  MessageCircle,
  Lock
} from "lucide-react";

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [previewStandardChat, setPreviewStandardChat] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);

  // Seed default Categories and Bot configuration to keep cold starts rich with information
  const seedDefaultDataIfNeeded = async () => {
    try {
      const catCol = collection(db, "categories");
      const catSnap = await getDocs(catCol);
      if (catSnap.empty) {
        const defaultCats = [
          {
            categoryId: "cat_deposit",
            name: "Payment Not Add Issue",
            infoText: "Agar payment load nahi hua, toh chinta mat karo! Apne transaction id/UPI screenshot submit karo. Humare manual admins 5 minutes me load kar denge direct wallet balance me."
          },
          {
            categoryId: "cat_earn",
            name: "Daily Earning Scheme",
            infoText: "Daily tasks complete karke, videos dekhke aur spin handle karke free rewards earn karein. Coins automatically cashout criteria match karenge."
          },
          {
            categoryId: "cat_withdraw",
            name: "How to Withdraw Money",
            infoText: "Account payout transfer limits: minimum cashout Rs. 100 on absolute UPI or Paytm Transfer systems. Transactions are approved inside 2-3 hours securely!"
          }
        ];

        for (const cat of defaultCats) {
          await setDoc(doc(db, "categories", cat.categoryId), cat);
        }
      }

      const configRef = doc(db, "app_config", "settings");
      const configSnap = await getDoc(configRef);
      if (!configSnap.exists()) {
        await setDoc(configRef, {
          botName: "Priya (Support Agent)",
          botAvatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150"
        });
      }
    } catch (err) {
      console.error("Cold start database seeding error:", err);
    }
  };

  // Listen to standard Auth State change
  useEffect(() => {
    const backupTimer = setTimeout(() => {
      setLoading(false);
    }, 2500);

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        
        const adminEmail = "umashankarbiz29@gmail.com";
        const emailAddress = currentUser.email || "";

        if (emailAddress.toLowerCase() === adminEmail.toLowerCase()) {
          setIsAdmin(true);
          await seedDefaultDataIfNeeded();
        } else {
          setIsAdmin(false);
          try {
            const userDocRef = doc(db, "users", currentUser.uid);
            await setDoc(userDocRef, {
              userId: currentUser.uid,
              displayName: currentUser.displayName || "User",
              email: currentUser.email || "",
              blocked: false,
              lastSeen: serverTimestamp()
            }, { merge: true });
          } catch (e) {
            console.warn("User metadata sync notice:", e);
          }
        }
      } else {
        setUser(null);
        setIsAdmin(false);
        setPreviewStandardChat(false);
      }
      setLoading(false);
      clearTimeout(backupTimer);
    });

    return () => {
      unsubscribe();
      clearTimeout(backupTimer);
    };
  }, []);

  // Standard Google Sign In handler
  const handleSignIn = async () => {
    setAuthError("");
    setIsSigningIn(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    try {
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      console.error("Google sign-in popup error:", error);
      const code = error?.code || "";
      if (code === "auth/popup-closed-by-user") {
        setAuthError("Sign-in window was closed.");
      } else {
        setAuthError(error.message || "Failed to sign in with Google.");
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  // Logout handler
  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setUser(null);
      setIsAdmin(false);
      setPreviewStandardChat(false);
    } catch (error) {
      console.error("Logout process error:", error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen h-[100dvh] bg-[#f0f2f5] flex flex-col justify-center items-center gap-3.5 text-slate-600 select-none font-sans" id="app-loading-screen">
        <RotateCw className="animate-spin text-[#00a884]" size={36} />
        <p className="text-xs font-bold tracking-widest uppercase font-mono text-slate-500">Connecting to helpline...</p>
      </div>
    );
  }

  // Auth Guard: Standard Google Sign-In Screen
  if (!user) {
    return (
      <div className="min-h-screen h-[100dvh] bg-[#f0f2f5] text-[#111b21] flex flex-col font-sans select-none relative overflow-y-auto" id="auth-landing-screen">
        {/* Top Header Banner */}
        <div className="h-[180px] sm:h-[220px] bg-[#00a884] w-full absolute top-0 left-0 z-0 flex items-center justify-center">
          <div className="max-w-md w-full px-6 flex items-center gap-3 mb-6 text-white">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shadow-sm shrink-0">
              <MessageCircle size={24} className="text-white" fill="currentColor" />
            </div>
            <div>
              <span className="font-extrabold tracking-tight text-lg uppercase block leading-tight">RozPlay Helpline</span>
              <span className="text-[11px] text-emerald-100 font-medium">Official 24/7 Live Support</span>
            </div>
          </div>
        </div>

        <div className="flex-1 z-10 flex items-center justify-center p-4 mt-10 sm:mt-16">
          <div className="max-w-md w-full bg-white border border-slate-200/80 p-6 sm:p-8 rounded-2xl shadow-xl flex flex-col gap-6 relative">
            
            {/* Status Header */}
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <span className="px-3 py-1 text-[11px] bg-[#eafef3] text-[#008069] border border-[#c0ebd1] font-bold rounded-full uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#00a884] animate-pulse"></span>
                Live Support Desk Online
              </span>
              <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                <Lock size={12} className="text-[#00a884]" />
                Encrypted
              </span>
            </div>

            {/* Title & Info */}
            <div className="text-center">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#111b21] tracking-tight leading-tight">
                Welcome to RozPlay Helpdesk
              </h1>
              <p className="text-xs sm:text-sm text-[#54656f] mt-2 leading-relaxed">
                Connect directly with our 24/7 live executive team for instant payment, earning, and withdrawal help.
              </p>
            </div>

            {/* Error Message */}
            {authError && (
              <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 p-3 rounded-xl text-left w-full leading-relaxed">
                {authError}
              </div>
            )}

            {/* Sign In With Google Button */}
            <div className="flex flex-col gap-3">
              <button
                type="button"
                id="google-signin-btn"
                onClick={handleSignIn}
                disabled={isSigningIn}
                className="w-full bg-white hover:bg-slate-50 border border-slate-300 hover:border-slate-400 text-slate-800 font-bold py-3.5 px-4 rounded-xl transition-all shadow-sm active:scale-[0.98] flex items-center justify-center gap-3 text-sm cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed group"
              >
                {isSigningIn ? (
                  <RotateCw size={18} className="animate-spin text-[#00a884]" />
                ) : (
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.85z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.85c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                )}
                <span>
                  {isSigningIn ? "Signing in..." : "Continue with Google"}
                </span>
              </button>
            </div>

            {/* Trust Badge */}
            <div className="flex items-center justify-center gap-2 border-t border-slate-100 pt-4 text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
              <ShieldCheck size={15} className="text-[#00a884]" />
              <span>Official RozPlay Support Helpline</span>
            </div>

          </div>
        </div>
      </div>
    );
  }

  // Admin routing panel (if user is umashankarbiz29@gmail.com)
  if (isAdmin && !previewStandardChat) {
    return (
      <AdminPanel 
        adminEmail={user.email || "umashankarbiz29@gmail.com"} 
        onLogout={handleSignOut} 
        onTogglePreview={() => setPreviewStandardChat(true)}
      />
    );
  }

  // Standard chat viewer
  return (
    <UserChat 
      userId={user.uid} 
      userEmail={user.email || ""} 
      userName={user.displayName || "User"}
      onLogout={handleSignOut}
      onToggleAdminView={() => setPreviewStandardChat(false)}
      isAdminUser={isAdmin}
    />
  );
}
