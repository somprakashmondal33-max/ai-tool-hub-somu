import React from 'react';
import {
  BookOpen,
  Code2,
  FileSpreadsheet,
  FileText,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Mail,
  Megaphone,
  MessageSquareText,
  PenTool,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Sparkles,
} from 'lucide-react';

export const HeroRobotMascot: React.FC<{ className?: string }> = ({ className = 'w-52 h-52' }) => (
  <svg
    viewBox="0 0 260 260"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="botAura" cx="50%" cy="45%" r="50%">
        <stop offset="0%" stopColor="#6366F1" stopOpacity="0.45" />
        <stop offset="60%" stopColor="#7C3AED" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="botShell" x1="65" y1="38" x2="195" y2="215" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="65%" stopColor="#E2E8F0" />
        <stop offset="100%" stopColor="#94A3B8" />
      </linearGradient>
      <linearGradient id="visorGrad" x1="82" y1="74" x2="178" y2="132" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0F172A" />
        <stop offset="100%" stopColor="#1E1B4B" />
      </linearGradient>
      <linearGradient id="chestBadge" x1="104" y1="168" x2="156" y2="200" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#6366F1" />
        <stop offset="100%" stopColor="#38BDF8" />
      </linearGradient>
    </defs>
    <circle cx="130" cy="130" r="118" fill="url(#botAura)" />
    {/* Shadow */}
    <ellipse cx="130" cy="236" rx="46" ry="8" fill="#020617" fillOpacity="0.45" />
    {/* Antenna */}
    <rect x="125" y="24" width="10" height="22" rx="5" fill="#94A3B8" />
    <circle cx="130" cy="22" r="9" fill="#38BDF8" />
    <circle cx="127" cy="19" r="3" fill="#E0F2FE" />
    {/* Left & Right Ear Pods */}
    <rect x="48" y="84" width="16" height="38" rx="8" fill="#6366F1" />
    <rect x="196" y="84" width="16" height="38" rx="8" fill="#6366F1" />
    {/* Head */}
    <rect x="60" y="44" width="140" height="106" rx="42" fill="url(#botShell)" />
    {/* Visor */}
    <rect x="78" y="66" width="104" height="62" rx="22" fill="url(#visorGrad)" />
    {/* Happy glowing eyes */}
    <path d="M100 94 C100 84 114 84 114 94" stroke="#38BDF8" strokeWidth="7" strokeLinecap="round" />
    <path d="M146 94 C146 84 160 84 160 94" stroke="#38BDF8" strokeWidth="7" strokeLinecap="round" />
    <path d="M119 110 Q130 118 141 110" stroke="#818CF8" strokeWidth="4.5" strokeLinecap="round" fill="none" />
    {/* Arms */}
    <rect x="52" y="156" width="22" height="44" rx="11" transform="rotate(14 52 156)" fill="url(#botShell)" />
    <rect x="186" y="160" width="22" height="44" rx="11" transform="rotate(-14 186 160)" fill="url(#botShell)" />
    {/* Torso */}
    <rect x="78" y="154" width="104" height="68" rx="30" fill="url(#botShell)" />
    {/* AI Chest Plate */}
    <rect x="102" y="168" width="56" height="34" rx="11" fill="url(#chestBadge)" />
    <text
      x="130"
      y="191"
      textAnchor="middle"
      fill="#FFFFFF"
      fontFamily="Plus Jakarta Sans, sans-serif"
      fontWeight="800"
      fontSize="18"
      letterSpacing="0.04em"
    >
      AI
    </text>
  </svg>
);

export const GiftBoxGraphic: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="boxGrad" x1="18" y1="38" x2="78" y2="84" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#6366F1" />
        <stop offset="100%" stopColor="#4338CA" />
      </linearGradient>
      <linearGradient id="ribbonGrad" x1="20" y1="20" x2="76" y2="82" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#EA580C" />
      </linearGradient>
    </defs>
    <rect x="20" y="42" width="56" height="40" rx="8" fill="url(#boxGrad)" />
    <rect x="16" y="30" width="64" height="16" rx="6" fill="#818CF8" />
    <rect x="43" y="30" width="10" height="52" rx="2" fill="url(#ribbonGrad)" />
    <rect x="16" y="35" width="64" height="7" fill="url(#ribbonGrad)" />
    <path d="M48 30 C36 14 22 22 32 30 Z" fill="#FBBF24" />
    <path d="M48 30 C60 14 74 22 64 30 Z" fill="#F59E0B" />
    <circle cx="20" cy="22" r="3" fill="#FBBF24" />
    <circle cx="78" cy="24" r="2.5" fill="#38BDF8" />
    <circle cx="74" cy="76" r="3" fill="#FBBF24" />
  </svg>
);

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  MessageSquareText,
  PenTool,
  FileText,
  RefreshCw,
  ShieldCheck,
  Globe,
  Mail,
  BookOpen,
  Code2,
  HelpCircle,
  UserCheck,
  ImageIcon,
  FileSpreadsheet,
  Megaphone,
};

export const ToolIconBadge: React.FC<{
  iconName: string;
  accentColor: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ iconName, accentColor, size = 'md' }) => {
  const Icon = ICON_MAP[iconName] ?? Sparkles;
  const dims =
    size === 'sm'
      ? 'w-9 h-9 rounded-lg'
      : size === 'lg'
        ? 'w-12 h-12 rounded-xl'
        : 'w-11 h-11 rounded-xl';
  const iconDims = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

  return (
    <div
      className={`${dims} shrink-0 flex items-center justify-center`}
      style={{
        backgroundColor: `${accentColor}20`,
        border: `1px solid ${accentColor}38`,
        color: accentColor,
      }}
    >
      <Icon className={iconDims} />
    </div>
  );
};
