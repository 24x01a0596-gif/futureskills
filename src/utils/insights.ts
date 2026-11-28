import type {
  SegmentDynamics,
  SessionAnalysisResult,
  TeachingSuggestion,
} from '../types/session';

export function buildStructuredRecommendations(
  result: Omit<
    SessionAnalysisResult,
    'recommendations' | 'structured_recommendations'
  >
): TeachingSuggestion[] {
  const suggestions: TeachingSuggestion[] = [];
  const {
    timeline,
    avg_people,
    peak_people,
    sustained_count,
    transient_count,
    avg_movement,
    inactivity_pct,
    audio_activity,
    segments,
    duration_seconds,
  } = result;

  if (segments.length === 3) {
    const [early, middle, late] = segments as [
      SegmentDynamics,
      SegmentDynamics,
      SegmentDynamics,
    ];

    if (early.avg_people > 0 && late.avg_people < early.avg_people * 0.78) {
      suggestions.push({
        category: 'Pacing',
        text: `Visible occupancy tapered from ${early.avg_people.toFixed(1)} in the early third to ${late.avg_people.toFixed(1)} in the late third; place a brief synthesis prompt or check-in before the closing segment.`,
      });
    } else if (late.avg_people > early.avg_people * 1.2 && early.avg_people >= 1) {
      suggestions.push({
        category: 'Room & Framing',
        text: `Visible presence increased toward the later portion of the session (${early.avg_people.toFixed(1)} to ${late.avg_people.toFixed(1)}); verify whether late arrivals missed opening instructions.`,
      });
    }

    if (
      middle.dynamics_index < early.dynamics_index * 0.75 &&
      early.dynamics_index > 20
    ) {
      suggestions.push({
        category: 'Interaction',
        text: `Multimodal dynamics dipped during the middle third (${middle.dynamics_index.toFixed(0)} vs ${early.dynamics_index.toFixed(0)} early); consider inserting a short peer discussion or worked problem at the midpoint.`,
      });
    }

    if (
      early.avg_movement > 0 &&
      late.avg_movement > early.avg_movement * 1.45 &&
      late.avg_movement > 1.2
    ) {
      suggestions.push({
        category: 'Pacing',
        text: 'Movement activity rose noticeably in the final third of the session, which often reflects transition periods, packing up, or group regrouping.',
      });
    }
  }

  if (peak_people === 0) {
    suggestions.push({
      category: 'Room & Framing',
      text: 'No distinct moving or foreground participant regions were detected; inspect camera framing, ambient contrast, or static seating alignment.',
    });
  } else {
    if (transient_count > sustained_count && transient_count >= 2) {
      suggestions.push({
        category: 'Room & Framing',
        text: `${transient_count} transient tracks appeared briefly compared to ${sustained_count} sustained tracks; verify camera angle stability to minimize occlusion or hallway pass-throughs.`,
      });
    }
    if (peak_people > avg_people * 1.6 && avg_people > 0) {
      suggestions.push({
        category: 'Pacing',
        text: `Peak visible count (${peak_people}) exceeded average room count (${avg_people.toFixed(1)}); review timeline peaks for entry/exit clustering.`,
      });
    }
  }

  if (inactivity_pct >= 65 && timeline.length >= 4) {
    suggestions.push({
      category: 'Interaction',
      text: `${inactivity_pct.toFixed(0)}% of sampled intervals showed low physical movement; pairing extended explanations with an active poll or Q&A break can vary classroom rhythm.`,
    });
  } else if (avg_movement > 3.5) {
    suggestions.push({
      category: 'Pacing',
      text: 'Sustained high movement across sampled frames indicates active lab, group, or transition work; interpret automated counts conservatively during heavy motion.',
    });
  }

  if (audio_activity === null) {
    suggestions.push({
      category: 'Audio & Clarity',
      text: 'Aggregate audio energy was unavailable for this media source; audio activity trends were excluded from the multimodal dynamics score.',
    });
  } else if (audio_activity < 12) {
    suggestions.push({
      category: 'Audio & Clarity',
      text: `Aggregate audio energy was low (${audio_activity.toFixed(1)}/100); confirm room microphone placement or note whether the clip captured silent individual study.`,
    });
  } else if (audio_activity > 68) {
    suggestions.push({
      category: 'Audio & Clarity',
      text: `Aggregate audio energy was elevated (${audio_activity.toFixed(1)}/100); if facilitating group discussion, schedule a brief quiet recap window before transitioning.`,
    });
  }

  if (duration_seconds < 20) {
    suggestions.push({
      category: 'Room & Framing',
      text: 'Short demonstration clip (under 20 seconds); analyze 5–15 minute classroom segments for stronger sustained-presence and pacing baselines.',
    });
  }

  if (suggestions.length === 0) {
    suggestions.push({
      category: 'Interaction',
      text: 'Sustained presence, movement rhythm, and audio activity remained steady across the sampled intervals. Combine these technical summaries with direct instructor observation.',
    });
  }

  return suggestions;
}

export function buildRecommendations(
  result: Omit<
    SessionAnalysisResult,
    'recommendations' | 'structured_recommendations'
  >
): string[] {
  return buildStructuredRecommendations(result).map(
    (item) => `[${item.category}] ${item.text}`
  );
}
