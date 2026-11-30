import femaleRedAvatar from '../assets/images/avatar_female_futuristic_red_1795992208929.jpg';
import maleGoldAvatar from '../assets/images/avatar_male_futuristic_gold_1795992210279.jpg';
import femaleGoldAvatar from '../assets/images/avatar_female_futuristic_gold_1795992210376.jpg';
import maleRedAvatar from '../assets/images/avatar_male_futuristic_red_1795992210672.jpg';
import maleBlueAvatar from '../assets/images/avatar_3d_stylized_blue_male_1796023767373.jpg';
import femaleEmeraldAvatar from '../assets/images/avatar_3d_stylized_emerald_female_1796023767448.jpg';
import malePurpleAvatar from '../assets/images/avatar_3d_stylized_purple_male_1796023768054.jpg';
import femaleCyanAvatar from '../assets/images/avatar_3d_stylized_cyan_female_v2_1796023785001.jpg';
import maleOrangeAvatar from '../assets/images/avatar_3d_stylized_orange_male_1796023769348.jpg';
import femalePinkAvatar from '../assets/images/avatar_3d_stylized_pink_female_1796023770116.jpg';

export type AvatarGender = 'female' | 'male';

export interface FuturisticAvatarOption {
  id: string;
  key: string;
  name: string;
  emoji: string;
  gender: AvatarGender | 'auto';
  url: string;
  description: string;
}

export const FUTURISTIC_AVATARS: FuturisticAvatarOption[] = [
  {
    id: 'auto',
    key: 'futuristic:auto',
    name: 'Automático pelo Nome (3D Auto)',
    emoji: '✨',
    gender: 'auto',
    url: '',
    description: 'Escolhe automaticamente um personagem 3D de corpo inteiro conforme o seu nome.'
  },
  {
    id: 'red_female',
    key: 'futuristic:red_female',
    name: 'Nzinga Cyber Red (3D)',
    emoji: '🌹',
    gender: 'female',
    url: femaleRedAvatar,
    description: 'Jovem futurista em traje vermelho neon com dado gigante e dinheiro na mão.'
  },
  {
    id: 'gold_male',
    key: 'futuristic:gold_male',
    name: 'Kassoma Cyber Gold (3D)',
    emoji: '👑',
    gender: 'male',
    url: maleGoldAvatar,
    description: 'Jovem futurista com viseira e casaco dourado segurando dado e notas.'
  },
  {
    id: 'gold_female',
    key: 'futuristic:gold_female',
    name: 'Lyra Cyber Gold (3D)',
    emoji: '⭐',
    gender: 'female',
    url: femaleGoldAvatar,
    description: 'Jovem futurista com visor dourado, dado branco gigante e leque de dinheiro.'
  },
  {
    id: 'red_male',
    key: 'futuristic:red_male',
    name: 'Luanda Cyber Red (3D)',
    emoji: '🔥',
    gender: 'male',
    url: maleRedAvatar,
    description: 'Jovem angolano futurista de casaco Luanda vermelho com dado luminoso e notas.'
  },
  {
    id: 'blue_male',
    key: 'futuristic:blue_male',
    name: 'Zack Cyber Blue (3D)',
    emoji: '⚡',
    gender: 'male',
    url: maleBlueAvatar,
    description: 'Pose dinâmica a caminhar com casaco azul neon, dado 6 luminoso e notas.'
  },
  {
    id: 'emerald_female',
    key: 'futuristic:emerald_female',
    name: 'Kira Emerald (3D)',
    emoji: '💚',
    gender: 'female',
    url: femaleEmeraldAvatar,
    description: 'Pose confiante com óculos verdes neon, dado esmeralda e maço de dinheiro.'
  },
  {
    id: 'purple_male',
    key: 'futuristic:purple_male',
    name: 'Axel Neon Purple (3D)',
    emoji: '🎧',
    gender: 'male',
    url: malePurpleAvatar,
    description: 'Pose de ação com auscultadores, a lançar dado roxo luminoso e notas.'
  },
  {
    id: 'cyan_female',
    key: 'futuristic:cyan_female',
    name: 'Nova Holo Cyan (3D)',
    emoji: '💎',
    gender: 'female',
    url: femaleCyanAvatar,
    description: 'Pose lateral estilosa em fato holográfico ciano com dado e leque de notas.'
  },
  {
    id: 'orange_male',
    key: 'futuristic:orange_male',
    name: 'Dante Solar Orange (3D)',
    emoji: '🧡',
    gender: 'male',
    url: maleOrangeAvatar,
    description: 'Pose descontraída com fato laranja futurista, dado brilhante e dinheiro.'
  },
  {
    id: 'pink_female',
    key: 'futuristic:pink_female',
    name: 'Maya Neon Pink (3D)',
    emoji: '🌸',
    gender: 'female',
    url: femalePinkAvatar,
    description: 'Pose vitoriosa de braços abertos com dado rosa brilhante e notas na mão.'
  }
];

const FEMALE_NAMES = new Set<string>([
  'ana', 'maria', 'joana', 'paula', 'carla', 'sandra', 'sofia', 'laura', 'ines', 'beatriz',
  'raquel', 'isabel', 'esmeralda', 'miriam', 'ruth', 'rute', 'ester', 'alicia', 'alice', 'nair',
  'solange', 'luisa', 'lucia', 'helena', 'cristina', 'patricia', 'vanessa', 'tatiana', 'catarina',
  'claudia', 'daniela', 'debora', 'diana', 'eduarda', 'elisa', 'fabiana', 'fernanda', 'filipa',
  'gabriela', 'gisela', 'helga', 'iara', 'irma', 'isadora', 'jessica', 'joice', 'joyce', 'juliana',
  'karina', 'katia', 'kelly', 'larissa', 'leticia', 'lidia', 'liliana', 'lorena', 'lourdes',
  'lurdes', 'magda', 'mara', 'marcela', 'margarida', 'mariana', 'marisa', 'marta', 'matilde',
  'melissa', 'monica', 'nadia', 'natalia', 'neusa', 'nilza', 'noemia', 'olga', 'pamela', 'priscila',
  'rebeca', 'renata', 'rita', 'rosa', 'rosana', 'sabrina', 'sara', 'silvia', 'simone', 'sonia',
  'suzana', 'telma', 'teresa', 'valeria', 'vera', 'veronica', 'vitoria', 'yasmin', 'yola',
  'yolanda', 'zuleica', 'nzinga', 'njinga', 'lueji', 'weza', 'tchissola', 'etelvina', 'esperanca',
  'graca', 'conceicao', 'rosario', 'fatima', 'carmen', 'celeste', 'celine', 'leonor', 'madalena',
  'benedita', 'francisca', 'clara', 'vanda', 'ivone', 'odete', 'alcina', 'alda', 'amelia',
  'anabela', 'andreia', 'angela', 'antonia', 'augusta', 'aurora', 'barbara', 'belmira', 'bruna',
  'camila', 'candida', 'carolina', 'cecilia', 'celia', 'cintia', 'dalila', 'delfina', 'dulce',
  'edna', 'elena', 'eliane', 'elisabete', 'elizabeth', 'elsa', 'emilia', 'erica', 'eugenia',
  'eunice', 'eva', 'evelyn', 'florinda', 'gloria', 'guiomar', 'idalina', 'ilidia', 'iolanda',
  'irene', 'iris', 'isaura', 'jacinta', 'janete', 'joaquina', 'josefa', 'judite', 'julia',
  'julieta', 'leila', 'lena', 'leonilda', 'lidiane', 'ligia', 'lina', 'lizete', 'luciana',
  'lucilia', 'luzia', 'mafalda', 'magdalena', 'maite', 'manuela', 'marcilia', 'marilia', 'marina',
  'marlene', 'maura', 'mercedes', 'micaela', 'milena', 'miranda', 'nadine', 'naomi', 'nazare',
  'neide', 'nelma', 'nidia', 'norma', 'nubia', 'olivia', 'paloma', 'quiteria', 'rafaela',
  'regina', 'rosangela', 'rose', 'rosita', 'roxana', 'salome', 'samara', 'selma', 'sharon',
  'sheila', 'soraia', 'stefanie', 'sueli', 'suzy', 'tania', 'tatiane', 'thais', 'ursula',
  'valquiria', 'vania', 'viviane', 'wilma', 'zenaide', 'zilma', 'nayara', 'mayra', 'keila',
  'djamila', 'yara', 'hadassa', 'alessandra', 'andresa', 'andressa', 'ariana', 'bianca', 'brenda',
  'cibele', 'daiana', 'dayane', 'denise', 'eliana', 'estefania', 'eveline', 'flavia', 'geovana',
  'giovana', 'ingrid', 'isabela', 'isabella', 'isabelle', 'jennifer', 'karen', 'laiane', 'lais',
  'luana', 'luara', 'mariane', 'mirela', 'nicole', 'paola', 'poliana', 'raissa', 'rayssa',
  'rosemary', 'silvana', 'stephanie', 'tamara', 'tamires', 'valesca', 'yasmin'
]);

const MALE_NAMES = new Set<string>([
  'lucas', 'matias', 'elias', 'tomas', 'jonas', 'isaias', 'luca', 'nikita', 'joshua', 'kassoma',
  'kilamba', 'huambo', 'lobito', 'namibe', 'kuito', 'malanje', 'uige', 'cabinda', 'joao', 'pedro',
  'paulo', 'carlos', 'manuel', 'jose', 'antonio', 'francisco', 'miguel', 'tiago', 'diogo', 'andre',
  'bruno', 'daniel', 'david', 'duarte', 'eduardo', 'fernando', 'filipe', 'gabriel', 'goncalo',
  'guilherme', 'gustavo', 'henrique', 'hugo', 'ivo', 'jorge', 'leandro', 'leonardo', 'luis',
  'luiz', 'marco', 'marcos', 'mario', 'mateus', 'nelson', 'nuno', 'rafael', 'ricardo', 'rodrigo',
  'rui', 'samuel', 'sergio', 'simao', 'vasco', 'victor', 'vitor', 'wilson', 'xavier', 'yuri',
  'edson', 'elton', 'hernani', 'helder', 'kilson', 'adilson', 'edilson', 'neidilson', 'nilton',
  'milton', 'claudio', 'flavio', 'fabio', 'ruben', 'valter', 'walter', 'valdemar', 'osvaldo',
  'orlando', 'ernesto', 'eugenio', 'emilio', 'domingos', 'agostinho', 'alexandre', 'bernardo',
  'caetano', 'cesar', 'cristiano', 'dario', 'dionisio', 'emiliano', 'estevao', 'evangelista',
  'ezequiel', 'feliciano', 'firmino', 'frederico', 'gaspar', 'geraldo', 'gilberto', 'heitor',
  'humberto', 'inacio', 'ismael', 'israel', 'jaime', 'jeremias', 'joaquim', 'juliao', 'juvenal',
  'lazaro', 'lino', 'lourenco', 'luciano', 'marcelo', 'mariano', 'mauricio', 'moises', 'natanael',
  'nicolau', 'octavio', 'odair', 'pascoal', 'patricio', 'paulino', 'raimundo', 'raul', 'reginaldo',
  'renato', 'roberto', 'rodolfo', 'rogerio', 'romao', 'ronaldo', 'roque', 'salvador', 'sebastiao',
  'severino', 'silvestre', 'telmo', 'teodoro', 'valentim', 'valerio', 'venancio', 'vicente',
  'viriato', 'ze', 'zeca', 'admin', 'administrador', 'jogador', 'kevin', 'eric', 'erick', 'allan',
  'alan', 'alex', 'bryan', 'caio', 'cauã', 'diego', 'douglas', 'elvis', 'emerson', 'erickson',
  'evandro', 'everton', 'fabiano', 'fabricio', 'felipe', 'flavio', 'giovani', 'igor', 'ivan',
  'jair', 'jean', 'jeferson', 'jhonatan', 'jonatas', 'jorge', 'julio', 'kaio', 'kauan', 'kelvin',
  'kleber', 'laercio', 'leonel', 'luan', 'luiz', 'maicon', 'marcio', 'maurilio', 'mauro',
  'maycon', 'nathan', 'otavio', 'patrick', 'pablo', 'renan', 'richard', 'robson', 'romulo',
  'sandro', 'sidney', 'silvio', 'tales', 'thales', 'thiago', 'tulio', 'vagner', 'vanderson',
  'vinicius', 'wagner', 'wanderson', 'wellington', 'wesley', 'william', 'wilson', 'yan', 'yago'
]);

function normalizeToken(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

export function detectGenderFromName(name?: string | null): AvatarGender {
  const clean = (name || '').trim();
  if (!clean) return 'male';

  const words = clean
    .split(/\s+/)
    .map(normalizeToken)
    .filter((w) => w.length > 0 && !['bot', 'sr', 'sra', 'dr', 'dra', 'dom', 'dona', 'ia'].includes(w));

  const first = words[0] || '';
  if (!first) return 'male';

  if (FEMALE_NAMES.has(first)) return 'female';
  if (MALE_NAMES.has(first)) return 'male';

  if (
    first.endsWith('a') ||
    first.endsWith('elle') ||
    first.endsWith('ine') ||
    first.endsWith('ice') ||
    first.endsWith('eth') ||
    first.endsWith('riz')
  ) {
    return 'female';
  }

  return 'male';
}

export function resolvePlayerAvatar(avatar?: string | null, playerName?: string | null): string {
  const raw = (avatar || '').trim();

  const found = FUTURISTIC_AVATARS.find((a) => a.key === raw);
  if (found && found.id !== 'auto' && found.url) {
    return found.url;
  }

  if (
    raw &&
    raw !== 'futuristic:auto' &&
    !raw.includes('api.dicebear.com') &&
    !raw.startsWith('futuristic:')
  ) {
    return raw;
  }

  const gender = detectGenderFromName(playerName);
  const femaleOptions = FUTURISTIC_AVATARS.filter((a) => a.gender === 'female');
  const maleOptions = FUTURISTIC_AVATARS.filter((a) => a.gender === 'male');

  let hash = 0;
  const seed = playerName || raw || 'N';
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash);

  if (gender === 'female' && femaleOptions.length > 0) {
    return femaleOptions[idx % femaleOptions.length].url;
  }
  if (maleOptions.length > 0) {
    return maleOptions[idx % maleOptions.length].url;
  }
  return FUTURISTIC_AVATARS[1].url;
}

export function getFuturisticAvatarLabel(avatar?: string | null, playerName?: string | null): string {
  const raw = (avatar || '').trim();
  const match = FUTURISTIC_AVATARS.find((a) => a.key === raw);
  if (match && match.id !== 'auto') return match.name;
  const gender = detectGenderFromName(playerName);
  return gender === 'female'
    ? 'Personagem 3D Feminino (Auto pelo Nome)'
    : 'Personagem 3D Masculino (Auto pelo Nome)';
}

export function getAvatarFilter(_avatarKey?: string | null): string {
  return 'none';
}
