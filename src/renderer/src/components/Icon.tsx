// Icon.tsx – All icons of the app, in one place. They come from Lucide (lucide.dev): simple line icons
// that all look alike. No emojis as icons (rule of the design system, see docs/design-system.md).
//
//   <Icon of={Camera} />            an icon next to text (screen readers skip it)
//   <Icon of={Camera} label="…" />  an icon on its own: screen readers read the label
import type { LucideIcon } from 'lucide-react';

export function Icon({
  of: Of,
  size,
  label,
  className,
}: {
  of: LucideIcon;
  size?: number;
  label?: string;
  className?: string;
}) {
  return (
    <Of
      className={'icon' + (className ? ' ' + className : '')}
      size={size ?? 20}
      strokeWidth={2}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  );
}

export {
  AlarmClock,
  Archive,
  ArchiveRestore,
  ArrowRight,
  ArrowRightLeft,
  Award,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Flame,
  FolderOpen,
  Hand,
  Images,
  ImageUp,
  Inbox,
  KeyRound,
  Layers,
  Library,
  Lightbulb,
  Lock,
  Merge,
  MessageCircleQuestion,
  Monitor,
  Moon,
  MoreHorizontal,
  NotebookPen,
  Paperclip,
  PartyPopper,
  Pencil,
  PencilLine,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  SkipForward,
  Smile,
  Sparkles,
  SquareTerminal,
  Star,
  Sun,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  TriangleAlert,
  Type,
  Upload,
  Users,
  WandSparkles,
  Wrench,
  X,
} from 'lucide-react';
