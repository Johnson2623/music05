// A fictional arrangement study for the interactive walkthrough. There is no recording.
const tempo = 80
const barSeconds = 4 * 60 / tempo
const clock = seconds => [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
const arrangement = [
  {
    label: 'Intro', bars: 4, energy_level: 2, tension_phase: 'setup',
    emotion_tag_zh: '靜候', dynamic_role: '鋼琴先獨奏兩小節，合成器長音從後方浮現。',
    groove_en: 'spaced quarter notes', timbre_en: 'soft felt hammers',
    vocal_presence: 'instrumental', vocal_layers_en: 'instrumental',
    instrument_delta: 'solo piano then pad', space_en: 'narrow piano with distant pad',
    arrangement_shift: 'leave room between attacks', chords_feel: 'open fifths', transition_sfx: 'pedal release'
  },
  {
    label: 'Verse 1', bars: 8, energy_level: 3, tension_phase: 'setup', repeat_group: 'verse',
    emotion_tag_zh: '傾訴', dynamic_role: '女聲近距離進唱，鋼琴在每句之間回應。',
    groove_en: 'straight eighths with rests', timbre_en: 'muted piano over soft pad',
    vocal_presence: 'lead_only', vocal_layers_en: 'close solo alto',
    instrument_delta: 'gently pulsing pad', space_en: 'dry centered lead',
    arrangement_shift: 'piano answers vocal gaps', chords_feel: 'gentle added ninths', transition_sfx: 'soft guitar pickup'
  },
  {
    label: 'Pre-Chorus', bars: 4, energy_level: 5, tension_phase: 'build',
    emotion_tag_zh: '期盼', dynamic_role: '木吉他撥弦與長音貝斯接手推進，鼓組在末小節進場。',
    groove_en: 'picked eighth notes', timbre_en: 'bright steel strings',
    vocal_presence: 'lead_only', vocal_layers_en: 'rising solo alto',
    instrument_delta: 'acoustic guitar and sustained bass enter', space_en: 'guitar just left of center',
    arrangement_shift: 'drums enter in last bar', chords_feel: 'held suspensions', transition_sfx: 'soft floor tom roll'
  },
  {
    label: 'Chorus 1', bars: 8, energy_level: 7, tension_phase: 'release', repeat_group: 'chorus',
    emotion_tag_zh: '舒展', dynamic_role: '鼓組第一次打出完整反拍，副歌後半加入一層和聲。',
    groove_en: 'snare on two and four', timbre_en: 'rounded kick and soft strums',
    vocal_presence: 'lead_with_backing', vocal_layers_en: 'one harmony joins halfway',
    instrument_delta: 'full kit enters', space_en: 'small hall around vocal pair',
    arrangement_shift: 'strumming replaces picking', chords_feel: 'bright major color', transition_sfx: 'brief cymbal choke'
  },
  {
    label: 'Verse 2', bars: 8, energy_level: 4, tension_phase: 'pullback', repeat_group: 'verse',
    emotion_tag_zh: '安定', dynamic_role: '退回獨唱，保留貝斯脈動，用鼓邊輕敲替代小鼓重拍。',
    groove_en: 'cross stick and muted eighths', timbre_en: 'warm fingerstyle bass',
    vocal_presence: 'lead_only', vocal_layers_en: 'solo alto returns',
    instrument_delta: 'piano rests and pad recedes', space_en: 'short room reflections',
    arrangement_shift: 'keep a quiet bass pulse', chords_feel: 'soft minor shading', transition_sfx: 'reverse guitar swell'
  },
  {
    label: 'Chorus 2', bars: 8, energy_level: 8, tension_phase: 'build', repeat_group: 'chorus',
    emotion_tag_zh: '同心', dynamic_role: '鋼琴重返，右側電吉他拉長尾音，雙聲部從第一句就加入。',
    groove_en: 'open hats on offbeats', timbre_en: 'clean electric guitar swells',
    vocal_presence: 'lead_with_backing', vocal_layers_en: 'two backing voices throughout',
    instrument_delta: 'piano and full drums return', space_en: 'right guitar balances left strums',
    arrangement_shift: 'bass anticipates downbeats', chords_feel: 'spread major voicings', transition_sfx: 'delay spill'
  },
  {
    label: 'Interlude', bars: 4, energy_level: 5, tension_phase: 'pullback',
    emotion_tag_zh: '留白', dynamic_role: '人聲與木吉他停下，讓電吉他延遲尾音穿過四小節。',
    groove_en: 'half time kick pulse', timbre_en: 'rounded electric guitar echoes',
    vocal_presence: 'instrumental', vocal_layers_en: 'instrumental',
    instrument_delta: 'acoustic guitar drops out', space_en: 'alternating left and right echoes',
    arrangement_shift: 'echoes fill vocal space', chords_feel: 'sustained pedal tone', transition_sfx: 'last echo fades'
  },
  {
    label: 'Bridge', bars: 12, energy_level: 6, tension_phase: 'build',
    emotion_tag_zh: '凝聚', dynamic_role: '先以鋼琴和齊唱收低，接著每四小節添回一層節奏。',
    groove_en: 'half time into straight eighths', timbre_en: 'low toms and rising pad',
    vocal_presence: 'choir_or_group', vocal_layers_en: 'unison opens into harmony',
    instrument_delta: 'bass then toms rejoin', space_en: 'group widens behind center piano',
    arrangement_shift: 'build in three waves', chords_feel: 'rising harmonic tension', transition_sfx: 'one beat stop'
  },
  {
    label: 'Final Chorus', bars: 16, energy_level: 10, tension_phase: 'peak', repeat_group: 'chorus',
    emotion_tag_zh: '歡慶', dynamic_role: '全團與合唱齊入，後八小節打開銅鈸，電吉他在句尾回應。',
    groove_en: 'full backbeat with driving eighths', timbre_en: 'ringing guitars and open cymbals',
    vocal_presence: 'choir_or_group', vocal_layers_en: 'alto above three part choir',
    instrument_delta: 'both guitars and full kit return', space_en: 'wide group behind centered lead',
    arrangement_shift: 'lift the second pass', chords_feel: 'broad major resolution', transition_sfx: 'long cymbal wash'
  },
  {
    label: 'Outro', bars: 8, energy_level: 2, tension_phase: 'lingering',
    emotion_tag_zh: '平靜', dynamic_role: '鼓與貝斯同時收住，回到開頭的鋼琴和合成器，留下自然殘響。',
    groove_en: 'unhurried quarter notes', timbre_en: 'felt piano and airy pad',
    vocal_presence: 'instrumental', vocal_layers_en: 'instrumental',
    instrument_delta: 'rhythm section and guitars stop', space_en: 'hall tail behind close piano',
    arrangement_shift: 'return to opening texture', chords_feel: 'settled added ninth', transition_sfx: 'natural decay'
  }
]

let elapsed = 0
const sections = arrangement.map((row, i) => {
  const start = elapsed
  elapsed += row.bars * barSeconds
  return {
    id: 'study_' + (i + 1), order: i + 1, source: 'demo',
    start_sec: start, end_sec: elapsed, start_mmss: clock(start), end_mmss: clock(elapsed),
    ...row
  }
})
const instrument = (name_en, name_zh, role, playing_style, timbre_note, order) => ({
  name_en, name_zh, role, playing_style, timbre_note,
  active_sections: order.map(i => sections[i - 1].label)
})
const instrumentation = {
  core_instruments: [
    instrument('Felt piano', '毛氈鋼琴', 'harmony_chords', 'spaced chord replies', 'soft attack', [1,2,3,4,6,7,8,9,10]),
    instrument('Acoustic guitar', '木吉他', 'rhythm_groove', 'picking to strumming', 'bright steel strings', [3,4,5,6,9]),
    instrument('Electric bass', '電貝斯', 'bass_foundation', 'fingerstyle', 'round and warm', [3,4,5,6,7,8,9]),
    instrument('Acoustic drums', '原聲鼓組', 'rhythm_groove', 'cross stick to full kit', 'deep kick', [3,4,5,6,7,8,9]),
    instrument('Electric guitar', '電吉他', 'counter_melody', 'volume swells', 'clear stereo delay', [5,6,7,9]),
    instrument('Synth pad', '合成器鋪底', 'pad_texture', 'sustained layers', 'airy', [1,2,3,4,5,6,7,8,9,10])
  ],
  percussion_groove: 'snare on two and four with open hats at the peak',
  bass_behavior: 'long bass notes become anticipations in the second chorus',
  micro_groove_pattern: 'straight eighths with a half time bridge opening',
  harmonic_progression_feel: 'suspended colors resolving into open major voicings',
  vocal_production_profile: 'close solo lead expands to group harmonies',
  vocal_register_shift: 'low intimate verses to lifted choruses',
  vocal_technique_detail: 'clear diction with sustained line endings',
  mix_and_space_impression: 'centered lead with acoustic left and electric right',
  mix_depth_layering: 'close piano and distant pad',
  mastering_and_reverb_profile: 'gentle compression and natural hall decay'
}
const track_overview = {
  duration_sec: elapsed, duration_mmss: clock(elapsed), estimated_bpm: tempo,
  time_signature: '4/4', estimated_key: 'D major', genre_primary: 'Contemporary Worship',
  genre_blend: ['acoustic pop', 'ambient rock'], era_vibe: 'modern live band',
  instrumental: false, vocal_gender_and_style: 'warm female alto',
  overall_arrangement_summary_zh: '鋼琴獨奏起步，三次副歌逐層加入和聲、電吉他與合唱團，尾奏回到安靜的鋼琴。'
}
const emotion_arc = {
  overall_mood_en: 'reflective to joyful', overall_mood_zh: '靜候、凝聚、歡慶、平靜',
  climax_mmss: sections.find(s => s.tension_phase === 'peak').start_mmss,
  climax_description_zh: '最後副歌全團與三聲部合唱齊入。'
}
const lyric_blueprint = {primary_language: 'zh-TW (繁體華語)', sections_skeleton: []}
const suno_export = {
  title_for_suno: 'Morning Prayer by the Reeds', title_zh: '蘆葦岸的晨禱',
  exclude_styles: 'trap hi-hats, distorted fuzz, hard clipping, robotic pitch correction'
}

export const demoReport56 = {
  demo_meta: {id: 'morning_reeds', style_tag: '當代敬拜樂團', description: '虛構編曲範例，時間與音樂特徵均為示範設定。'},
  track_overview, sections, instrumentation, emotion_arc, lyric_blueprint, suno_export,
  analysis51: {
    proDetailVersion: 1,
    observed: Object.fromEntries(Object.entries({track_overview, instrumentation, emotion_arc, lyric_blueprint, suno_export})
      .map(([group, record]) => [group, Object.keys(record)]))
  }
}
