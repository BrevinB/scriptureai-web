'use client';

import { useState } from 'react';
import { Loader2, Sparkles, BookOpen, X, Check } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useCreatePrayerRequest } from '@/hooks/usePrayer';
import { getAuthHeaders, SubscriptionError } from '@/lib/api-client';
import type { PrayerCategory, RelatedScripture } from '@/types/models';

// Prayer categories matching iOS app
const PRAYER_CATEGORIES: { value: PrayerCategory; label: string; icon: string }[] = [
  { value: 'personal', label: 'Personal', icon: '🧑' },
  { value: 'family', label: 'Family', icon: '🏠' },
  { value: 'friends', label: 'Friends', icon: '👥' },
  { value: 'health', label: 'Health', icon: '❤️' },
  { value: 'work', label: 'Work', icon: '💼' },
  { value: 'church', label: 'Church', icon: '⛪' },
  { value: 'world', label: 'World', icon: '🌍' },
  { value: 'thanksgiving', label: 'Thanksgiving', icon: '🙏' },
  { value: 'guidance', label: 'Guidance', icon: '🧭' },
  { value: 'other', label: 'Other', icon: '⭐' },
];

interface ScriptureSuggestion {
  id: string;
  reference: string;
  text: string;
  relevance: string;
}

interface CreatePrayerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreatePrayerSheet({ open, onOpenChange }: CreatePrayerSheetProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<PrayerCategory>('personal');
  const [relatedScriptures, setRelatedScriptures] = useState<RelatedScripture[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Scripture suggestions state
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [showSuggestionsDialog, setShowSuggestionsDialog] = useState(false);
  const [suggestions, setSuggestions] = useState<ScriptureSuggestion[]>([]);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);

  const createPrayer = useCreatePrayerRequest();

  const isValid = title.trim().length > 0 && description.trim().length > 0;
  const canGetSuggestions = description.trim().length >= 10;

  const handleGetSuggestions = async () => {
    if (!canGetSuggestions) return;

    setIsLoadingSuggestions(true);
    setSuggestionsError(null);

    try {
      const response = await fetch('/api/prayer/scriptures', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ prayerRequest: description }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        // Handle subscription errors specially
        if (response.status === 403 && errorData.code === 'SUBSCRIPTION_REQUIRED') {
          throw new SubscriptionError(
            errorData.error || 'Scripture suggestions require a Pro subscription',
            errorData.feature || 'prayer_guidance'
          );
        }
        if (response.status === 401) {
          throw new Error('Please sign in to get scripture suggestions');
        }
        throw new Error(errorData.error || 'Failed to get suggestions');
      }

      const data = await response.json();
      setSuggestions(data.suggestions);
      setShowSuggestionsDialog(true);
    } catch (err) {
      setSuggestionsError(err instanceof Error ? err.message : 'Failed to get suggestions');
    } finally {
      setIsLoadingSuggestions(false);
    }
  };

  const handleToggleSuggestion = (suggestion: ScriptureSuggestion) => {
    const exists = relatedScriptures.some((s) => s.reference === suggestion.reference);
    if (exists) {
      setRelatedScriptures(relatedScriptures.filter((s) => s.reference !== suggestion.reference));
    } else {
      setRelatedScriptures([
        ...relatedScriptures,
        {
          id: crypto.randomUUID(),
          reference: suggestion.reference,
          text: suggestion.text,
        },
      ]);
    }
  };

  const handleRemoveScripture = (id: string) => {
    setRelatedScriptures(relatedScriptures.filter((s) => s.id !== id));
  };

  const handleCreate = async () => {
    if (!isValid) return;

    setError(null);

    try {
      await createPrayer.mutateAsync({
        title: title.trim(),
        prayerDescription: description.trim(),
        category,
        status: 'Ongoing',
        isFavorite: false,
        reminderEnabled: false,
        answeredTestimony: '',
        relatedScriptures,
      });

      toast({
        title: 'Prayer added',
        description: `"${title.trim()}" has been added to your journal`,
      });

      // Reset form and close
      resetForm();
      onOpenChange(false);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to create prayer';
      setError(errorMessage);
      toast({
        title: 'Failed to add prayer',
        description: errorMessage,
        variant: 'destructive',
      });
    }
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setCategory('personal');
    setRelatedScriptures([]);
    setSuggestions([]);
    setError(null);
    setSuggestionsError(null);
  };

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      resetForm();
    }
    onOpenChange(isOpen);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>New Prayer Request</DialogTitle>
            <DialogDescription>
              Add a new prayer request to your journal. God hears your prayers.
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[60vh] pr-4">
            <div className="grid gap-4 py-4">
              {/* Title */}
              <div className="grid gap-2">
                <Label htmlFor="title">Prayer Title</Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Healing for Mom"
                />
              </div>

              {/* Category Selection */}
              <div className="grid gap-2">
                <Label>Category</Label>
                <div className="flex flex-wrap gap-2">
                  {PRAYER_CATEGORIES.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setCategory(cat.value)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors ${
                        category === cat.value
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted hover:bg-muted/80'
                      }`}
                    >
                      <span>{cat.icon}</span>
                      <span>{cat.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Description */}
              <div className="grid gap-2">
                <Label htmlFor="description">Prayer Request</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what you're praying for..."
                  rows={5}
                />
              </div>

              {/* Scripture Suggestions Button */}
              {canGetSuggestions && (
                <div className="grid gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-blue-500" />
                    <Label>Scripture Suggestions</Label>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 border-blue-200 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                    onClick={handleGetSuggestions}
                    disabled={isLoadingSuggestions}
                  >
                    {isLoadingSuggestions ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Finding Scriptures...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        Get Scripture Suggestions
                      </>
                    )}
                  </Button>
                  {suggestionsError && (
                    <p className="text-sm text-destructive">{suggestionsError}</p>
                  )}
                </div>
              )}

              {/* Selected Scriptures */}
              {relatedScriptures.length > 0 && (
                <div className="grid gap-2">
                  <Label>Related Scriptures</Label>
                  <div className="space-y-2">
                    {relatedScriptures.map((scripture) => (
                      <div
                        key={scripture.id}
                        className="flex items-start gap-2 rounded-lg bg-blue-500/5 p-3"
                      >
                        <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-blue-600">{scripture.reference}</p>
                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {scripture.text}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 shrink-0"
                          onClick={() => handleRemoveScripture(scripture.id)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Error Display */}
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={createPrayer.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={!isValid || createPrayer.isPending}
            >
              {createPrayer.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                'Create Prayer'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Scripture Suggestions Dialog */}
      <Dialog open={showSuggestionsDialog} onOpenChange={setShowSuggestionsDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Scripture Suggestions</DialogTitle>
            <DialogDescription>
              Tap to add scriptures to your prayer request
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[60vh]">
            <div className="space-y-3 pr-4">
              {suggestions.map((suggestion) => {
                const isSelected = relatedScriptures.some(
                  (s) => s.reference === suggestion.reference
                );
                return (
                  <button
                    key={suggestion.id}
                    type="button"
                    onClick={() => handleToggleSuggestion(suggestion)}
                    className={`w-full rounded-lg p-4 text-left transition-colors ${
                      isSelected
                        ? 'bg-blue-500/10 ring-1 ring-blue-500/20'
                        : 'bg-muted hover:bg-muted/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{suggestion.reference}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {suggestion.text}
                        </p>
                        <p className="mt-2 text-xs text-blue-600">
                          {suggestion.relevance}
                        </p>
                      </div>
                      <div className="shrink-0">
                        {isSelected ? (
                          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-500 text-white">
                            <Check className="h-3 w-3" />
                          </div>
                        ) : (
                          <div className="h-5 w-5 rounded-full border-2 border-muted-foreground/30" />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button onClick={() => setShowSuggestionsDialog(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
