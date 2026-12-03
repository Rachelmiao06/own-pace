// How much talking the captions show. Captions stand in for listening: nobody listened to the sound.
const NOISE = /\[[^\]]*\]|\([^)]*(music|applause|laugh)[^)]*\)|♪[^♪]*♪|♪/gi;

export function speech(captions, duration) {
  if (!captions.length || !duration) return { wordsPerMinute: 0, musicLineShare: 0, quietShare: 1, talkMinutes: 0 };
  let words = 0;
  let musicLines = 0;
  const talkedMinutes = new Set();
  for (const line of captions) {
    const said = line.text.replace(NOISE, " ").trim();
    const n = said ? said.split(/\s+/).length : 0;
    if (/\[\s*(music|música|musik|musique|音楽|音乐|음악)\s*\]|♪/i.test(line.text) && n < 3) musicLines += 1;
    words += n;
    if (n >= 3) talkedMinutes.add(Math.floor(line.start / 60));
  }
  const minutes = Math.max(1, Math.ceil(duration / 60));
  return {
    wordsPerMinute: Math.round(words / (duration / 60)),
    musicLineShare: Math.round((musicLines / captions.length) * 100) / 100,
    // Share of the video's minutes in which nobody says three words in a row.
    quietShare: Math.round((1 - talkedMinutes.size / minutes) * 100) / 100,
  };
}
