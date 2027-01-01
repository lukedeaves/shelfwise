import { createElement } from "react";
import {
  Anchor, Archive, Armchair, Award, Baby, Bike, BookMarked, BookOpen, Box, Brush, Camera, Car, Clapperboard, Coffee,
  Crown, Dices, Disc3, Dumbbell, Feather, Flower2, Gamepad2, Gem, Gift, Glasses, Guitar, Hammer, Headphones, Key,
  KeyRound, Lamp, Leaf, Medal, Music, Package, Palette, PenTool, Puzzle, Rocket, Shirt, Sofa, Sparkles, Star, Stamp,
  Sword, Tag, Ticket, Trophy, Watch, Wine, Wrench, type LucideIcon,
} from "lucide-react";

/** Icons you can pick for a category. Stored by name. */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Gamepad2, Dices, Clapperboard, Disc3, BookOpen, BookMarked, Music, Headphones, Guitar, Puzzle, Trophy, Medal, Award,
  Crown, KeyRound, Key, Wrench, Hammer, Sofa, Armchair, Lamp, Shirt, Watch, Glasses, Gem, Camera, Palette, Brush,
  PenTool, Feather, Stamp, Ticket, Tag, Gift, Package, Box, Archive, Car, Bike, Rocket, Anchor, Sword, Dumbbell,
  Coffee, Wine, Flower2, Leaf, Baby, Sparkles, Star,
};

export function categoryIcon(name: string | null | undefined): LucideIcon {
  return (name && CATEGORY_ICONS[name]) || Package;
}

export function CategoryIcon({ name, className }: { name: string | null | undefined; className?: string }) {
  return createElement(categoryIcon(name), { className });
}
