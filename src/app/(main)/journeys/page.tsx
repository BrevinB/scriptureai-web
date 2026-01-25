'use client';

import { useState } from 'react';
import { Plus, Search, Flame, BookOpen, Users, Lightbulb, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PaywallCard } from '@/components/subscription/PaywallView';
import { useSubscription } from '@/hooks/useSubscription';

// Placeholder journey data
const PLACEHOLDER_JOURNEYS = [
  {
    id: '1',
    title: 'Romans: The Gospel Explained',
    category: 'book',
    difficulty: 'intermediate',
    totalDays: 16,
    currentDay: 8,
    isStarted: true,
    isCompleted: false,
  },
  {
    id: '2',
    title: 'Foundations of Faith',
    category: 'foundations',
    difficulty: 'beginner',
    totalDays: 7,
    currentDay: 0,
    isStarted: false,
    isCompleted: false,
  },
  {
    id: '3',
    title: 'The Life of David',
    category: 'character',
    difficulty: 'deep',
    totalDays: 14,
    currentDay: 14,
    isStarted: true,
    isCompleted: true,
  },
];

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  book: <BookOpen className="h-4 w-4" />,
  topic: <Lightbulb className="h-4 w-4" />,
  character: <Users className="h-4 w-4" />,
  foundations: <Trophy className="h-4 w-4" />,
};

const DIFFICULTY_COLORS: Record<string, string> = {
  beginner: 'bg-green-500/10 text-green-600',
  intermediate: 'bg-yellow-500/10 text-yellow-600',
  deep: 'bg-red-500/10 text-red-600',
};

export default function JourneysPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('in-progress');
  const { isPro, showJourneyPaywall } = useSubscription();

  const inProgressJourneys = PLACEHOLDER_JOURNEYS.filter(j => j.isStarted && !j.isCompleted);
  const completedJourneys = PLACEHOLDER_JOURNEYS.filter(j => j.isCompleted);
  const availableJourneys = PLACEHOLDER_JOURNEYS.filter(j => !j.isStarted);

  // Placeholder streak
  const currentStreak = 5;

  // Handle create button click with paywall check
  const handleCreateClick = () => {
    if (!isPro) {
      showJourneyPaywall();
      return;
    }
    // TODO: Open create journey sheet
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Journeys</h1>
        <Button size="sm" className="gap-2" onClick={handleCreateClick}>
          <Plus className="h-4 w-4" />
          Create
        </Button>
      </div>

      {/* Pro Feature Banner */}
      {!isPro && (
        <PaywallCard reason={{ type: 'featureLimit', reason: 'journeyLocked' }} />
      )}

      {/* Streak Banner */}
      {currentStreak > 0 && (
        <Card className="border-none bg-gradient-to-r from-orange-500/10 to-yellow-500/10">
          <CardContent className="flex items-center gap-4 py-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-500/20">
              <Flame className="h-6 w-6 text-orange-500" />
            </div>
            <div>
              <p className="font-semibold">{currentStreak} Day Streak!</p>
              <p className="text-sm text-muted-foreground">
                Keep it going! Complete today&apos;s reading.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search journeys..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="in-progress">
            In Progress ({inProgressJourneys.length})
          </TabsTrigger>
          <TabsTrigger value="completed">
            Completed ({completedJourneys.length})
          </TabsTrigger>
          <TabsTrigger value="browse">Browse</TabsTrigger>
        </TabsList>

        <TabsContent value="in-progress" className="mt-4">
          <ScrollArea className="h-[calc(100vh-480px)]">
            <div className="space-y-3">
              {inProgressJourneys.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  <p>No journeys in progress</p>
                  <p className="text-sm">Start a new journey to begin studying</p>
                </div>
              ) : (
                inProgressJourneys.map((journey) => (
                  <JourneyCard key={journey.id} journey={journey} />
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="completed" className="mt-4">
          <ScrollArea className="h-[calc(100vh-480px)]">
            <div className="space-y-3">
              {completedJourneys.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  <p>No completed journeys yet</p>
                  <p className="text-sm">Finish a journey to see it here</p>
                </div>
              ) : (
                completedJourneys.map((journey) => (
                  <JourneyCard key={journey.id} journey={journey} />
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="browse" className="mt-4">
          <ScrollArea className="h-[calc(100vh-480px)]">
            <div className="space-y-3">
              {availableJourneys.map((journey) => (
                <JourneyCard key={journey.id} journey={journey} />
              ))}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface Journey {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  totalDays: number;
  currentDay: number;
  isStarted: boolean;
  isCompleted: boolean;
}

function JourneyCard({ journey }: { journey: Journey }) {
  const progress = journey.isStarted
    ? (journey.currentDay / journey.totalDays) * 100
    : 0;

  return (
    <Card className="cursor-pointer transition-colors hover:bg-muted/50">
      <CardHeader className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {CATEGORY_ICONS[journey.category]}
              <CardTitle className="truncate text-base">
                {journey.title}
              </CardTitle>
            </div>
            <CardDescription className="mt-1">
              {journey.totalDays} days
              {journey.isStarted && !journey.isCompleted && (
                <> &bull; Day {journey.currentDay}</>
              )}
            </CardDescription>
          </div>
          <Badge
            variant="secondary"
            className={DIFFICULTY_COLORS[journey.difficulty]}
          >
            {journey.difficulty}
          </Badge>
        </div>

        {/* Progress bar */}
        {journey.isStarted && (
          <div className="mt-3 h-2 rounded-full bg-muted">
            <div
              className={`h-2 rounded-full transition-all ${
                journey.isCompleted ? 'bg-green-500' : 'bg-primary'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </CardHeader>
    </Card>
  );
}
