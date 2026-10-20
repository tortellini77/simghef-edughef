import type { generateServerAdminAiInsights } from './api';
import type { mergeQualiopiAiReport } from './qualiopiAiReports';
import type { AiInsightsReport } from '../types';

type GenerateAiInsights = typeof generateServerAdminAiInsights;
type MergeAiReport = typeof mergeQualiopiAiReport;

type QualiopiAiFeedback = {
  tone: 'success' | 'error';
  message: string;
};

export async function generateQualiopiSuggestionsAiReport({
  promptData,
  fallbackReport,
  generateAiInsights,
  mergeAiReport,
  setSuggestionsAiReport,
  setIsGenerating,
  openStoredAiReport,
  setFeedback,
  now = () => new Date(),
}: {
  promptData: Record<string, unknown>;
  fallbackReport: AiInsightsReport;
  generateAiInsights: GenerateAiInsights;
  mergeAiReport: MergeAiReport;
  setSuggestionsAiReport: (report: AiInsightsReport) => void;
  setIsGenerating: (isGenerating: boolean) => void;
  openStoredAiReport: (report: AiInsightsReport) => void;
  setFeedback: (feedback: QualiopiAiFeedback) => void;
  now?: () => Date;
}): Promise<AiInsightsReport> {
  const fallbackWithMeta: AiInsightsReport = {
    ...fallbackReport,
    generatedAt: now().toISOString(),
  };

  const result = await generateAiInsights('qualiopi_suggestions', promptData);
  const finalReport = result.ok
    ? mergeAiReport(
        {
          ...fallbackWithMeta,
          generator: result.generator,
          model: result.model,
        },
        {
          ...result.report,
          generatedAt: now().toISOString(),
          generator: result.generator,
          model: result.model,
        }
      )
    : {
        ...fallbackWithMeta,
        keyFindings: [...fallbackWithMeta.keyFindings, result.message].filter(Boolean).slice(0, 8),
        recommendations: [
          ...fallbackWithMeta.recommendations,
          "Relancer l'analyse IA une fois le service distant à nouveau disponible.",
        ].slice(0, 8),
      };

  setSuggestionsAiReport(finalReport);
  setIsGenerating(false);
  openStoredAiReport(finalReport);
  setFeedback({
    tone: result.ok ? 'success' : 'error',
    message: result.message,
  });

  return finalReport;
}
