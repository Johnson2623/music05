// Raw rule scores are not probabilities. Use one vote per window for long tracks.
export function scores(m){
  const {specStats:sp,hpss,groove,timbreMir}=m;
  const {sub:subR,bass,lowMid:lowMidR,vocalMid:vocMidR,presence:presR}=Object.fromEntries(sp.bands.map(b=>[b.key,b.ratio]));
  const lowTotal=subR+bass;
        return {
          ballad: (m.estBpm < 88 ? 3.2 : 0) + (m.crestFactorDb >= 11 ? 2 : 0) + (groove.drumPatternId === "half_time_ballad" ? 2.5 : 0) + (hpss.percussiveRatio < 0.24 ? 1.5 : 0) + (lowMidR + vocMidR > 50 ? 1 : 0),
          electronic: (m.estBpm >= 114 && m.estBpm <= 138 ? 2 : 0) + (groove.drumPatternId === "four_on_the_floor" ? 3.5 : 0) + (subR >= 9 ? 2.8 : 0) + (groove.tempoStabilityPct >= 89 ? 2.0 : 0) + (m.crestFactorDb < 8.8 ? 1.5 : 0),
          hiphop: (m.estBpm >= 72 && m.estBpm <= 108 ? 2 : 0) + (lowTotal >= 38 ? 3 : 0) + (groove.drumPatternId === "syncopated_groove" ? 2.2 : 0) + (m.avgOnsetRate >= 3.2 ? 1.8 : 0),
          rock: (m.estBpm >= 100 && m.estBpm <= 155 ? 2 : 0) + (presR >= 13 ? 3 : 0) + (sp.spectralFlatness >= 0.11 ? 2 : 0) + (timbreMir.hnrDb < 12 ? 1.5 : 0) + (hpss.percussiveRatio >= 0.24 ? 1.2 : 0),
          acoustic: (m.crestFactorDb >= 12 ? 3 : 0) + (hpss.percussiveRatio < 0.18 ? 2.4 : 0) + (subR < 6 ? 2 : 0) + (timbreMir.hnrDb >= 12 ? 1.5 : 0),
          cinematic: (m.dynamicRangeDb >= 14 ? 3 : 0) + (groove.tempoStabilityPct < 62 ? 2.4 : 0) + (timbreMir.sustainRatio >= 0.52 ? 2.0 : 0) + (sp.stereoWidth >= 0.48 ? 1.5 : 0),
          pop: 2.6
        };

}
