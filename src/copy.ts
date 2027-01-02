import type { RoutineId } from './core/types.ts'

export interface MoveCopy {
  name: string
  /** What the coach says one bar ahead. */
  cue: string
}

export interface RoutineCopy {
  name: string
  moves: Readonly<Record<string, MoveCopy>>
}

/** `{n}` marks a number. */
export interface UiCopy {
  start: string
  sit: string
  stand: string
  care: string
  careOff: string
  talk: string
  days: string
  noDays: string
  ready: string
  next: string
  rest: string
  resume: string
  again: string
  fromStart: string
  continueSet: string
  home: string
  slow: string
  normal: string
  lively: string
  safety: string
  /** The same for a set that holds something heavy. */
  weights: string
  done: string
  minutes: string
  more: string
  enough: string
  dance: string
  walk: string
  health: string
  cinema: string
  coachSet: string
  canSit: string
  countFilms: string
  change: string
  restart: string
  fetching: string
  unavailable: string
  coach: string
  real: string
  leftAt: string
  leftSeconds: string
  short: string
  thinking: string
  offline: string
  source: string
}

export interface Copy {
  ui: UiCopy
  routines: Readonly<Record<RoutineId, RoutineCopy>>
}

export const copy: Copy = {
  ui: {
    start: 'OK 开始',
    sit: '坐着练',
    stand: '站着练',
    care: '关怀模式',
    careOff: '标准模式',
    talk: '找小舒聊聊',
    days: '花开 {n} 朵',
    noDays: '一天一朵花',
    ready: '预备',
    next: '接着',
    rest: '歇一歇',
    resume: '继续',
    again: '再来一次',
    fromStart: '从头练',
    continueSet: '继续第 {n} 节',
    home: '回广场',
    slow: '慢慢来',
    normal: '不快不慢',
    lively: '轻快些',
    safety: '椅子放稳在手边，不舒服就停',
    weights: '水瓶椅子放手边，不舒服就停',
    done: '动了就好',
    minutes: '{n} 分钟',
    more: '再动一会',
    enough: '今天到这里',
    dance: '广场舞',
    walk: '健步走',
    health: '养生操',
    cinema: '露天电影',
    coachSet: '跟着领操练',
    canSit: '可以坐着',
    countFilms: '{n} 部',
    change: '换一套',
    restart: '从头放',
    fetching: '正在取片',
    unavailable: '这部暂时放不了，换一部吧',
    coach: '领操',
    real: '真人',
    leftAt: '上次看到 {n} 分',
    leftSeconds: '上次看到 {n} 秒',
    short: '不到 1 分钟',
    thinking: '让我想想',
    offline: '我现在说不上话，先动一动，等会再聊',
    source: '内容由 AI 生成',
  },
  routines: {
    jiamusi: {
      name: '佳木斯快乐舞步',
      moves: {
        'arm-circle': { name: '直臂回环', cue: '两臂画大圆，先左后右' },
        'reach-swing': { name: '伸展下摆', cue: '两臂向前，向上，再后摆' },
        'front-shrug': { name: '前平耸肩', cue: '两臂前伸，一步一耸肩' },
        'chest-open': { name: '前平扩胸', cue: '前臂横开两下，竖开两下' },
        'side-swing': { name: '直臂侧摆', cue: '两臂轮流过头，左右侧弯' },
        penguin: { name: '企鹅步', cue: '两臂往后伸，左右摇' },
        'trunk-turn': { name: '平曲体转', cue: '前臂端平，用腰左右转' },
        'front-kick': { name: '侧曲前踢腿', cue: '左脚起步，三步一踢' },
        'hip-sway': { name: '掐腰摆髋', cue: '两手叉腰，左右各摆两下' },
      },
    },
    baduanjin: {
      name: '八段锦',
      moves: {
        opening: { name: '预备势', cue: '左脚开步，两手抱球' },
        'hold-sky': { name: '两手托天', cue: '十指交叉，翻掌托天' },
        archer: { name: '左右开弓', cue: '一脚跨开，拉个满弓' },
        'single-lift': { name: '单举', cue: '一手上托，一手下按' },
        'look-back': { name: '往后瞧', cue: '两臂打开，慢慢回头看' },
        sway: { name: '摇头摆尾', cue: '两手扶腿，身体慢慢摇' },
        'slide-down': { name: '两手攀足', cue: '两手上举，沿腰腿滑到膝' },
        'slow-fist': { name: '攒拳怒目', cue: '拳头慢慢推，眼睛瞪圆' },
        'heel-drop': { name: '背后七颠', cue: '脚跟提起，轻轻落，共七次' },
        closing: { name: '收势', cue: '两手叠在腹前，慢慢呼气' },
      },
    },
    taichi: {
      name: '太极',
      moves: {
        commence: { name: '起势', cue: '两臂缓缓抬起，再按下' },
        'horse-mane': { name: '野马分鬃', cue: '两手抱球，迈步，上下分开' },
        'brush-knee': { name: '搂膝拗步', cue: '一手搂膝，一手前推' },
        'repulse-monkey': { name: '倒卷肱', cue: '手往后绕，退步，向前推' },
        'birds-tail': { name: '揽雀尾', cue: '两手前撑，后带，再推两次' },
        'cloud-hands': { name: '云手', cue: '腰左右转，手随腰走' },
        'cross-hands': { name: '十字手', cue: '两手画圆，胸前交叉' },
        close: { name: '收势', cue: '两手分开，慢慢落下' },
      },
    },
    yangko: {
      name: '秧歌',
      moves: {
        'walk-sway': { name: '扭步', cue: '膝盖放松，一步一扭' },
        'cross-step': { name: '十字步', cue: '左脚交叉向前，踩四角' },
        'cross-fan': { name: '扬扇十字步', cue: '右手扬扇子，左手扬手绢' },
        'three-one': { name: '三进一退', cue: '往前三步，退步回头' },
        'wrist-flower': { name: '里挽花', cue: '手腕向里挽，再往下压' },
        butterfly: { name: '蝴蝶花', cue: '两臂交叉，向外展开' },
        'big-open': { name: '大开花', cue: '胸前合拢，托上去，再打开' },
        'bow-out': { name: '谢幕', cue: '两手打开，鞠个躬' },
      },
    },
    animals: {
      name: '五禽戏',
      moves: {
        'tiger-lift': { name: '虎举', cue: '两手握拳提起，张掌上撑' },
        'tiger-pounce': { name: '虎扑', cue: '两臂前伸，虎爪扑下' },
        'deer-antlers': { name: '鹿抵', cue: '一脚上步，鹿角随腰转' },
        'deer-run': { name: '鹿奔', cue: '一脚上步，往后坐，背拱起' },
        'bear-turn': { name: '熊运', cue: '腰慢慢画圈，手贴着肚子' },
        'bear-sway': { name: '熊晃', cue: '胯提脚落，肩膀前后晃' },
        'monkey-lift': { name: '猿提', cue: '两手勾起，耸肩，转头看' },
        'monkey-pick': { name: '猿摘', cue: '眼望桃子，上步去摘' },
        'crane-stretch': { name: '鸟伸', cue: '两手叠起，下按，再向后展' },
        'crane-fly': { name: '鸟飞', cue: '两臂像翅膀，起起落落' },
      },
    },
    clap: {
      name: '拍手操',
      moves: {
        'rub-hands': { name: '搓手', cue: '两手合十，一上一下搓' },
        'palm-clap': { name: '拍掌心', cue: '两掌相对，一拍一响' },
        'thumb-web': { name: '拍虎口', cue: '虎口张开，两手对着碰' },
        'hand-backs': { name: '拍手背', cue: '右手拍左手背，再换手' },
        'finger-lace': { name: '十指交叉', cue: '十指张开，交叉着拍' },
        'arm-pat': { name: '拍手臂', cue: '内侧拍下去，外侧拍上来' },
        'shoulder-pat': { name: '拍肩', cue: '右手拍左肩，四下换边' },
        'front-back': { name: '前后拍手', cue: '前拍一下，后拍一下' },
        'thigh-pat': { name: '拍腿', cue: '身体微弯，两手拍大腿' },
        'shake-out': { name: '抖手', cue: '两手放松，轻轻抖' },
      },
    },
    neck: {
      name: '肩颈操',
      moves: {
        'shoulder-roll': { name: '绕肩', cue: '指尖搭肩，手肘向后绕' },
        'shrug-drop': { name: '耸肩沉肩', cue: '两肩提起，停住，再放下' },
        'head-turn': { name: '左顾右盼', cue: '头慢慢向左转，再向右' },
        'ear-shoulder': { name: '侧耳', cue: '左耳靠左肩，再换右边' },
        'chin-nod': { name: '收下巴', cue: '下巴后收，慢慢点头' },
        'head-press': { name: '头手相抗', cue: '头手轻轻对推，照常呼吸' },
        'open-chest': { name: '开肩', cue: '两臂展开，再向前抱圆' },
        'elbow-back': { name: '夹背', cue: '两肘向下往后，夹紧背' },
        'let-go': { name: '放松', cue: '两臂轻轻抬，落下呼气' },
      },
    },
    strength: {
      name: '健身',
      moves: {
        'warm-swing': { name: '摆臂热身', cue: '握轻哑铃或水瓶，向旁点脚' },
        'biceps-curl': { name: '弯举', cue: '手肘贴身，弯起再慢放' },
        'sit-squat': { name: '坐蹲', cue: '站着往后蹲，坐着伸直腿' },
        'overhead-press': { name: '推举', cue: '耳旁往上推，推时呼气' },
        'hip-hinge': { name: '俯身', cue: '背挺直，从胯往前弯' },
        'bent-row': { name: '俯身划船', cue: '背挺直，两肘往后拉' },
        'side-raise': { name: '侧平举', cue: '手肘微弯，抬到肩膀高' },
        'arm-extend': { name: '向后伸臂', cue: '俯身夹肘，小臂往后伸' },
        'calf-raise': { name: '抬脚跟', cue: '放下哑铃，扶椅抬脚跟' },
        'let-go': { name: '放松', cue: '肩膀往后绕，慢慢呼气' },
      },
    },
    chair: {
      name: '椅上操',
      moves: {
        'sit-tall': { name: '坐直呼吸', cue: '两臂抬起，坐直吸气' },
        'ankle-flex': { name: '勾脚绷脚', cue: '一脚前伸，绷直再勾起' },
        'seated-march': { name: '坐着踏步', cue: '左脚先抬，原地踏步' },
        'punch-march': { name: '踏步冲拳', cue: '拳头向前四下，向上四下' },
        'leg-extend': { name: '伸腿', cue: '一腿伸直，停住，慢慢放' },
        'chest-stretch': { name: '扩胸', cue: '两臂向外开，挺起胸' },
        'side-reach': { name: '侧伸', cue: '一手扶椅，一臂伸过头' },
        'hug-turn': { name: '抱肩转体', cue: '两手抱肩，转左再转右' },
        'heel-raise': { name: '脚跟脚尖', cue: '脚跟起落，脚尖起落' },
        settle: { name: '坐定', cue: '两手浮起，再落到腿上' },
      },
    },
  },
}
