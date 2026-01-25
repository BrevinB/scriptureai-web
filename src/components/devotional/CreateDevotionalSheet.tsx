'use client';

import { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useCreateDevotional } from '@/hooks/useDevotional';
import { getAuthHeaders, LimitError } from '@/lib/api-client';
import type { DevotionalScheduleType } from '@/types/models';

// Predefined topics matching iOS app
const DEVOTIONAL_TOPICS = [
  { value: 'Prayer', label: 'Prayer', icon: '🙏' },
  { value: 'Faith', label: 'Faith', icon: '✝️' },
  { value: 'Hope', label: 'Hope', icon: '🌅' },
  { value: 'Love', label: 'Love', icon: '❤️' },
  { value: 'Peace', label: 'Peace', icon: '🍃' },
  { value: 'Joy', label: 'Joy', icon: '😊' },
  { value: 'Gratitude', label: 'Gratitude', icon: '🎁' },
  { value: 'Forgiveness', label: 'Forgiveness', icon: '↩️' },
  { value: 'Strength', label: 'Strength', icon: '⚡' },
  { value: 'Wisdom', label: 'Wisdom', icon: '🧠' },
  { value: 'Courage', label: 'Courage', icon: '🛡️' },
  { value: 'Trust', label: 'Trust', icon: '🤲' },
  { value: 'Worship', label: 'Worship', icon: '🎵' },
  { value: 'Relationships', label: 'Relationships', icon: '👥' },
  { value: 'Family', label: 'Family', icon: '🏠' },
  { value: 'Overcoming Anxiety', label: 'Overcoming Anxiety', icon: '💚' },
  { value: 'Overcoming Fear', label: 'Overcoming Fear', icon: '🛡️' },
  { value: 'Divine Guidance', label: 'Divine Guidance', icon: '📍' },
  { value: 'Life Purpose', label: 'Life Purpose', icon: '🎯' },
  { value: 'Spiritual Renewal', label: 'Spiritual Renewal', icon: '🔄' },
  { value: 'custom', label: 'Custom Topic', icon: '✏️' },
];

interface CreateDevotionalSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateDevotionalSheet({ open, onOpenChange }: CreateDevotionalSheetProps) {
  const [selectedTopic, setSelectedTopic] = useState('Prayer');
  const [customTopic, setCustomTopic] = useState('');
  const [numberOfDays, setNumberOfDays] = useState(1);
  const [numberOfQuestions, setNumberOfQuestions] = useState(3);
  const [scheduleType, setScheduleType] = useState<DevotionalScheduleType>('undated');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createDevotional = useCreateDevotional();

  const topic = selectedTopic === 'custom' ? customTopic : selectedTopic;
  const isValid = selectedTopic !== 'custom' || customTopic.trim().length > 0;

  const handleGenerate = async () => {
    if (!isValid) return;

    setIsGenerating(true);
    setError(null);

    try {
      // Call AI generation API
      const response = await fetch('/api/devotional/generate', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          topic,
          numberOfDays,
          numberOfQuestions,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        // Handle limit errors specially
        if (response.status === 403 && data.code?.includes('LIMIT_REACHED')) {
          throw new LimitError(
            data.error || 'You\'ve reached your devotional limit. Upgrade to Pro for unlimited access.',
            data.code,
            data.limit,
            data.current
          );
        }
        if (response.status === 401) {
          throw new Error('Please sign in to create devotionals');
        }
        throw new Error(data.error || 'Failed to generate devotional');
      }

      const { devotionals } = await response.json();
      console.log('Generated devotionals:', devotionals.length);

      // Save each generated devotional to CloudKit
      for (let i = 0; i < devotionals.length; i++) {
        const devotional = devotionals[i];
        console.log('Saving devotional to CloudKit:', devotional.title);

        try {
          const saved = await createDevotional.mutateAsync({
            title: devotional.title,
            topic,
            scripture: devotional.scripture,
            scriptureText: devotional.scriptureText,
            reflection: devotional.reflection,
            application: devotional.application,
            prayer: devotional.prayer,
            questions: devotional.questions || [],
            seriesTitle: numberOfDays > 1 ? `${topic} Journey` : undefined,
            dayNumber: numberOfDays > 1 ? i + 1 : undefined,
            totalDays: numberOfDays > 1 ? numberOfDays : undefined,
            isFromChat: false,
            chatId: undefined,
            isFavorite: false,
            isCompleted: false,
            completedAt: undefined,
            scheduleType,
            startDate: undefined,
            weekday: undefined,
          });
          console.log('Saved devotional:', saved.id);
        } catch (saveError) {
          console.error('Failed to save devotional to CloudKit:', saveError);
          throw saveError;
        }
      }

      // Show success toast
      toast({
        title: numberOfDays > 1 ? 'Devotional series created' : 'Devotional created',
        description: numberOfDays > 1
          ? `${numberOfDays}-day "${topic}" series is ready`
          : `"${topic}" devotional is ready`,
      });

      // Reset form and close
      setSelectedTopic('Prayer');
      setCustomTopic('');
      setNumberOfDays(1);
      setNumberOfQuestions(3);
      setScheduleType('undated');
      onOpenChange(false);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to generate devotional';
      setError(errorMessage);
      toast({
        title: 'Failed to create devotional',
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Create Devotional
          </DialogTitle>
          <DialogDescription>
            Choose a topic and let AI create a meaningful devotional with Scripture, reflection, and prayer.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          {/* Topic Selection */}
          <div className="grid gap-2">
            <Label htmlFor="topic">Topic</Label>
            <Select value={selectedTopic} onValueChange={setSelectedTopic}>
              <SelectTrigger>
                <SelectValue placeholder="Select a topic" />
              </SelectTrigger>
              <SelectContent className="max-h-[300px]">
                {DEVOTIONAL_TOPICS.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    <span className="flex items-center gap-2">
                      <span>{t.icon}</span>
                      <span>{t.label}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Custom Topic Input */}
          {selectedTopic === 'custom' && (
            <div className="grid gap-2">
              <Label htmlFor="customTopic">Custom Topic</Label>
              <Input
                id="customTopic"
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="Enter your topic..."
              />
            </div>
          )}

          {/* Number of Days */}
          <div className="grid gap-2">
            <Label htmlFor="days">Series Length</Label>
            <Select
              value={numberOfDays.toString()}
              onValueChange={(v) => setNumberOfDays(parseInt(v))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 Day (Single devotional)</SelectItem>
                <SelectItem value="3">3 Days</SelectItem>
                <SelectItem value="5">5 Days</SelectItem>
                <SelectItem value="7">7 Days (1 week)</SelectItem>
                <SelectItem value="14">14 Days (2 weeks)</SelectItem>
                <SelectItem value="21">21 Days (3 weeks)</SelectItem>
                <SelectItem value="30">30 Days (1 month)</SelectItem>
              </SelectContent>
            </Select>
            {numberOfDays > 1 && (
              <p className="text-xs text-muted-foreground">
                Create a {numberOfDays}-day devotional series
              </p>
            )}
          </div>

          {/* Number of Questions */}
          <div className="grid gap-2">
            <Label htmlFor="questions">Reflection Questions</Label>
            <Select
              value={numberOfQuestions.toString()}
              onValueChange={(v) => setNumberOfQuestions(parseInt(v))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 Question</SelectItem>
                <SelectItem value="2">2 Questions</SelectItem>
                <SelectItem value="3">3 Questions</SelectItem>
                <SelectItem value="4">4 Questions</SelectItem>
                <SelectItem value="5">5 Questions</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Error Display */}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isGenerating}
          >
            Cancel
          </Button>
          <Button
            onClick={handleGenerate}
            disabled={!isValid || isGenerating}
            className="gap-2"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Create
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
