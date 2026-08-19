export interface Message {
  messageId: string;
  sender: "user" | "bot";
  text: string;
  mediaUrl?: string;
  timestamp: any; // Firestore Timestamp style
}

export interface Category {
  categoryId: string;
  name: string;
  infoText: string;
}

export interface SupportAgent {
  id: string;
  name: string;
  avatarUrl: string;
  role?: string;
  mood?: "sexy_flirty" | "sweet_friendly" | "professional" | "witty" | "strict" | string;
}

export interface AppConfig {
  botName: string;
  botAvatarUrl: string;
  mood?: "sexy_flirty" | "sweet_friendly" | "professional" | "witty" | "strict" | string;
  agents?: SupportAgent[];
}

export interface UserProfile {
  userId: string;
  email: string;
  displayName?: string;
  phone?: string;
  appUserId?: string;
  isWebView?: boolean;
  isAnonymous?: boolean;
  blocked: boolean;
  lastSeen: string;
}

export interface Conversation {
  userId: string;
  userEmail: string;
  lastMessage: string;
  updatedAt: any;
  hasScreenshots?: boolean;
  flaggedPolice?: boolean;
}
