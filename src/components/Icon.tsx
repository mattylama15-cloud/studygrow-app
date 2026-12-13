// Jednotné ikony appky — sada Phosphor (phosphoricons.com, licence MIT).
//
// Kód appky dál píše jména ikon z Ionicons (`name="timer-outline"`), tahle
// komponenta je přeloží na Phosphor. Díky tomu se nemuselo přepisovat stovky
// míst a ikony mají všude stejnou tloušťku čáry. Jméno, které tu chybí,
// se vykreslí původní ikonou Ionicons, takže nic nezmizí.
import React from 'react';
import { StyleProp, ViewStyle, TextStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { House } from 'phosphor-react-native/src/icons/House';
import { Timer } from 'phosphor-react-native/src/icons/Timer';
import { Cards } from 'phosphor-react-native/src/icons/Cards';
import { ChatCircle } from 'phosphor-react-native/src/icons/ChatCircle';
import { ChatsCircle } from 'phosphor-react-native/src/icons/ChatsCircle';
import { DotsThree } from 'phosphor-react-native/src/icons/DotsThree';
import { Question } from 'phosphor-react-native/src/icons/Question';
import { ArrowsClockwise } from 'phosphor-react-native/src/icons/ArrowsClockwise';
import { Notebook } from 'phosphor-react-native/src/icons/Notebook';
import { CalendarBlank } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CalendarCheck } from 'phosphor-react-native/src/icons/CalendarCheck';
import { GraduationCap } from 'phosphor-react-native/src/icons/GraduationCap';
import { UsersThree } from 'phosphor-react-native/src/icons/UsersThree';
import { CaretRight } from 'phosphor-react-native/src/icons/CaretRight';
import { CaretLeft } from 'phosphor-react-native/src/icons/CaretLeft';
import { CaretDown } from 'phosphor-react-native/src/icons/CaretDown';
import { CaretUp } from 'phosphor-react-native/src/icons/CaretUp';
import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { PlusCircle } from 'phosphor-react-native/src/icons/PlusCircle';
import { Lightning } from 'phosphor-react-native/src/icons/Lightning';
import { Camera } from 'phosphor-react-native/src/icons/Camera';
import { Image } from 'phosphor-react-native/src/icons/Image';
import { Images } from 'phosphor-react-native/src/icons/Images';
import { Microphone } from 'phosphor-react-native/src/icons/Microphone';
import { Trash } from 'phosphor-react-native/src/icons/Trash';
import { X } from 'phosphor-react-native/src/icons/X';
import { XCircle } from 'phosphor-react-native/src/icons/XCircle';
import { Check } from 'phosphor-react-native/src/icons/Check';
import { CheckCircle } from 'phosphor-react-native/src/icons/CheckCircle';
import { Checks } from 'phosphor-react-native/src/icons/Checks';
import { CheckSquare } from 'phosphor-react-native/src/icons/CheckSquare';
import { Square } from 'phosphor-react-native/src/icons/Square';
import { PencilSimple } from 'phosphor-react-native/src/icons/PencilSimple';
import { NotePencil } from 'phosphor-react-native/src/icons/NotePencil';
import { Gear } from 'phosphor-react-native/src/icons/Gear';
import { Sliders } from 'phosphor-react-native/src/icons/Sliders';
import { User } from 'phosphor-react-native/src/icons/User';
import { UserPlus } from 'phosphor-react-native/src/icons/UserPlus';
import { UserMinus } from 'phosphor-react-native/src/icons/UserMinus';
import { Star } from 'phosphor-react-native/src/icons/Star';
import { Trophy } from 'phosphor-react-native/src/icons/Trophy';
import { Repeat } from 'phosphor-react-native/src/icons/Repeat';
import { Coffee } from 'phosphor-react-native/src/icons/Coffee';
import { BookOpen } from 'phosphor-react-native/src/icons/BookOpen';
import { Paperclip } from 'phosphor-react-native/src/icons/Paperclip';
import { PaperPlaneRight } from 'phosphor-react-native/src/icons/PaperPlaneRight';
import { Key } from 'phosphor-react-native/src/icons/Key';
import { SignOut } from 'phosphor-react-native/src/icons/SignOut';
import { SignIn } from 'phosphor-react-native/src/icons/SignIn';
import { Translate } from 'phosphor-react-native/src/icons/Translate';
import { Palette } from 'phosphor-react-native/src/icons/Palette';
import { Moon } from 'phosphor-react-native/src/icons/Moon';
import { Sun } from 'phosphor-react-native/src/icons/Sun';
import { Info } from 'phosphor-react-native/src/icons/Info';
import { WarningCircle } from 'phosphor-react-native/src/icons/WarningCircle';
import { Lightbulb } from 'phosphor-react-native/src/icons/Lightbulb';
import { ShareNetwork } from 'phosphor-react-native/src/icons/ShareNetwork';
import { Copy } from 'phosphor-react-native/src/icons/Copy';
import { Flag } from 'phosphor-react-native/src/icons/Flag';
import { Prohibit } from 'phosphor-react-native/src/icons/Prohibit';
import { FileText } from 'phosphor-react-native/src/icons/FileText';
import { List } from 'phosphor-react-native/src/icons/List';
import { Globe } from 'phosphor-react-native/src/icons/Globe';
import { Pause } from 'phosphor-react-native/src/icons/Pause';
import { Stop } from 'phosphor-react-native/src/icons/Stop';
import { SpeakerHigh } from 'phosphor-react-native/src/icons/SpeakerHigh';
import { Play } from 'phosphor-react-native/src/icons/Play';
import { Eye } from 'phosphor-react-native/src/icons/Eye';
import { EyeSlash } from 'phosphor-react-native/src/icons/EyeSlash';
import { HandTap } from 'phosphor-react-native/src/icons/HandTap';
import { Envelope } from 'phosphor-react-native/src/icons/Envelope';
import { CloudCheck } from 'phosphor-react-native/src/icons/CloudCheck';
import { CloudSlash } from 'phosphor-react-native/src/icons/CloudSlash';
import { Clock } from 'phosphor-react-native/src/icons/Clock';
import { ShieldCheck } from 'phosphor-react-native/src/icons/ShieldCheck';
import { ArrowUp } from 'phosphor-react-native/src/icons/ArrowUp';
import { ArrowRight } from 'phosphor-react-native/src/icons/ArrowRight';
import { ArrowCircleRight } from 'phosphor-react-native/src/icons/ArrowCircleRight';
import { ArrowSquareOut } from 'phosphor-react-native/src/icons/ArrowSquareOut';
import { Flask } from 'phosphor-react-native/src/icons/Flask';
import { Calculator } from 'phosphor-react-native/src/icons/Calculator';
import { ClipboardText } from 'phosphor-react-native/src/icons/ClipboardText';
import { Code } from 'phosphor-react-native/src/icons/Code';
import { Cube } from 'phosphor-react-native/src/icons/Cube';
import { DownloadSimple } from 'phosphor-react-native/src/icons/DownloadSimple';
import { FolderOpen } from 'phosphor-react-native/src/icons/FolderOpen';
import { Magnet } from 'phosphor-react-native/src/icons/Magnet';
import { DeviceMobile } from 'phosphor-react-native/src/icons/DeviceMobile';
import { Stack } from 'phosphor-react-native/src/icons/Stack';
import { Leaf } from 'phosphor-react-native/src/icons/Leaf';
import { MusicNote } from 'phosphor-react-native/src/icons/MusicNote';
import { TextAa } from 'phosphor-react-native/src/icons/TextAa';
import { Barbell } from 'phosphor-react-native/src/icons/Barbell';
import { Presentation } from 'phosphor-react-native/src/icons/Presentation';
import { FloppyDisk } from 'phosphor-react-native/src/icons/FloppyDisk';
import { RadioButton } from 'phosphor-react-native/src/icons/RadioButton';
import { CircleIcon as Circle } from 'phosphor-react-native/src/icons/Circle';
import { At } from 'phosphor-react-native/src/icons/At';
import { CreditCard } from 'phosphor-react-native/src/icons/CreditCard';
import { Flower } from 'phosphor-react-native/src/icons/Flower';
import { Record } from 'phosphor-react-native/src/icons/Record';
import { Lock } from 'phosphor-react-native/src/icons/Lock';
import { LockOpen } from 'phosphor-react-native/src/icons/LockOpen';
import { Bell } from 'phosphor-react-native/src/icons/Bell';
import { Heart } from 'phosphor-react-native/src/icons/Heart';
import { Funnel } from 'phosphor-react-native/src/icons/Funnel';

type PIcon = React.ComponentType<{ size?: number; color?: string; weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone'; style?: any }>;

// Ionicons (bez přípony -outline/-sharp) → Phosphor
const MAP: Record<string, PIcon> = {
  add: Plus, 'add-circle': PlusCircle, albums: Cards, 'alert-circle': WarningCircle,
  'arrow-forward': ArrowRight, 'arrow-forward-circle': ArrowCircleRight, 'arrow-up': ArrowUp, at: At,
  attach: Paperclip, ban: Prohibit, book: BookOpen, bulb: Lightbulb, cafe: Coffee, calculator: Calculator,
  calendar: CalendarBlank, 'calendar-clear': CalendarBlank, 'calendar-number': CalendarCheck, camera: Camera,
  card: CreditCard, chatbubbles: ChatsCircle, chatbubble: ChatCircle, 'chatbubble-ellipses': ChatCircle,
  checkbox: CheckSquare, checkmark: Check, 'checkmark-circle': CheckCircle, 'checkmark-done-circle': Checks,
  'chevron-back': CaretLeft, 'chevron-down': CaretDown, 'chevron-forward': CaretRight, 'chevron-up': CaretUp,
  clipboard: ClipboardText, close: X, 'close-circle': XCircle, 'cloud-done': CloudCheck, 'cloud-offline': CloudSlash,
  code: Code, 'code-slash': Code, cog: Gear, 'color-palette': Palette, copy: Copy, create: NotePencil, cube: Cube,
  'document-text': FileText, document: FileText, download: DownloadSimple, earth: Globe, easel: Presentation,
  'ellipsis-horizontal': DotsThree, enter: SignIn, exit: SignOut, eye: Eye, 'eye-off': EyeSlash, fitness: Barbell,
  flag: Flag, flame: CheckCircle, flash: Lightning, flask: Flask, 'folder-open': FolderOpen, globe: Globe,
  'hand-left': HandTap, 'help-circle': Question, home: House, image: Image, images: Images,
  'information-circle': Info, key: Key, language: Translate, leaf: Leaf, list: List, 'log-in': SignIn,
  'log-out': SignOut, magnet: Magnet, mail: Envelope, menu: List, mic: Microphone, moon: Moon,
  'musical-notes': MusicNote, open: ArrowSquareOut, options: Sliders, pause: Pause, pencil: PencilSimple,
  people: UsersThree, person: User, 'person-add': UserPlus, 'person-remove': UserMinus,
  'phone-portrait': DeviceMobile, play: Play, 'radio-button-off': Circle, 'radio-button-on': RadioButton,
  recording: Record, refresh: ArrowsClockwise, 'refresh-circle': ArrowsClockwise, repeat: Repeat, rose: Flower,
  save: FloppyDisk, school: GraduationCap, send: PaperPlaneRight, settings: Gear, share: ShareNetwork,
  'share-social': ShareNetwork, 'shield-checkmark': ShieldCheck, sparkles: Lightning, square: Square, star: Star,
  stop: Stop, sunny: Sun, text: TextAa, time: Clock, timer: Timer, today: CalendarCheck, trash: Trash, 'volume-high': SpeakerHigh,
  trophy: Trophy, layers: Stack, notebook: Notebook, lock: Lock, 'lock-closed': Lock, 'lock-open': LockOpen,
  notifications: Bell, heart: Heart, funnel: Funnel, filter: Funnel, 'ellipsis-vertical': DotsThree,
};

// Tyhle ikony vypadají líp plné (přehrát, pauza, stop, hvězda).
const ALWAYS_FILL = new Set(['play', 'pause', 'stop', 'star', 'recording']);

type Props = {
  name: keyof typeof Ionicons.glyphMap | string;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle | TextStyle>;
  /** 'fill' = plná ikona (aktivní karta v liště), jinak obrysová */
  weight?: 'regular' | 'bold' | 'fill';
};

function IconImpl({ name, size = 22, color, style, weight }: Props) {
  const key = String(name).replace(/-(outline|sharp)$/, '');
  const P = MAP[key];
  if (!P) return <Ionicons name={name as any} size={size} color={color} style={style as any} />;
  const w = weight ?? (ALWAYS_FILL.has(key) ? 'fill' : 'regular');
  return <P size={size} color={color} weight={w} style={style} />;
}

// `glyphMap` zůstává kvůli typům `keyof typeof Ionicons.glyphMap` v celé appce.
export const Icon = Object.assign(IconImpl, { glyphMap: Ionicons.glyphMap });
export default Icon;
