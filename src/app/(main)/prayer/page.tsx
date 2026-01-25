'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Heart, CheckCircle2, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { CreatePrayerSheet } from '@/components/prayer/CreatePrayerSheet';
import { usePrayerRequests } from '@/hooks/usePrayer';
import type { PrayerRequest, PrayerCategory } from '@/types/models';

const CATEGORY_COLORS: Record<PrayerCategory, string> = {
  personal: 'bg-blue-500/10 text-blue-600',
  family: 'bg-purple-500/10 text-purple-600',
  friends: 'bg-indigo-500/10 text-indigo-600',
  health: 'bg-red-500/10 text-red-600',
  work: 'bg-yellow-500/10 text-yellow-600',
  church: 'bg-emerald-500/10 text-emerald-600',
  world: 'bg-sky-500/10 text-sky-600',
  thanksgiving: 'bg-orange-500/10 text-orange-600',
  guidance: 'bg-green-500/10 text-green-600',
  other: 'bg-gray-500/10 text-gray-600',
};

const CATEGORY_LABELS: Record<PrayerCategory, string> = {
  personal: 'Personal',
  family: 'Family',
  friends: 'Friends',
  health: 'Health',
  work: 'Work',
  church: 'Church',
  world: 'World',
  thanksgiving: 'Thanksgiving',
  guidance: 'Guidance',
  other: 'Other',
};

export default function PrayerPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('ongoing');
  const [showCreateSheet, setShowCreateSheet] = useState(false);

  const { data: prayers = [], isLoading } = usePrayerRequests();

  // Filter prayers by search and tab
  const filteredPrayers = useMemo(() => {
    let result = [...prayers];

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (p) =>
          p.title.toLowerCase().includes(query) ||
          p.prayerDescription.toLowerCase().includes(query)
      );
    }

    return result;
  }, [prayers, searchQuery]);

  const ongoingPrayers = useMemo(
    () => filteredPrayers.filter((p) => p.status === 'Ongoing'),
    [filteredPrayers]
  );

  const answeredPrayers = useMemo(
    () => filteredPrayers.filter((p) => p.status === 'Answered'),
    [filteredPrayers]
  );

  const favoritePrayers = useMemo(
    () => filteredPrayers.filter((p) => p.isFavorite),
    [filteredPrayers]
  );

  // Calculate stats
  const totalPrayerCount = useMemo(
    () => prayers.reduce((sum, p) => sum + p.prayerCount, 0),
    [prayers]
  );

  const handlePrayerClick = (prayer: PrayerRequest) => {
    router.push(`/prayer/${prayer.id}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Prayer Journal</h1>
        <Button size="sm" className="gap-2" onClick={() => setShowCreateSheet(true)}>
          <Plus className="h-4 w-4" />
          New Prayer
        </Button>
      </div>

      {/* Create Prayer Sheet */}
      <CreatePrayerSheet open={showCreateSheet} onOpenChange={setShowCreateSheet} />

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-3 text-center">
          <p className="text-2xl font-bold text-primary">
            {isLoading ? '-' : prayers.filter((p) => p.status === 'Ongoing').length}
          </p>
          <p className="text-xs text-muted-foreground">Ongoing</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-2xl font-bold text-green-600">
            {isLoading ? '-' : prayers.filter((p) => p.status === 'Answered').length}
          </p>
          <p className="text-xs text-muted-foreground">Answered</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-2xl font-bold text-orange-600">
            {isLoading ? '-' : totalPrayerCount}
          </p>
          <p className="text-xs text-muted-foreground">Total Prayers</p>
        </Card>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search prayers..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="ongoing" className="gap-1">
            <Clock className="h-3 w-3" />
            Ongoing
          </TabsTrigger>
          <TabsTrigger value="answered" className="gap-1">
            <CheckCircle2 className="h-3 w-3" />
            Answered
          </TabsTrigger>
          <TabsTrigger value="favorites" className="gap-1">
            <Heart className="h-3 w-3" />
            Favorites
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ongoing" className="mt-4">
          <PrayerList
            prayers={ongoingPrayers}
            isLoading={isLoading}
            onPrayerClick={handlePrayerClick}
            emptyMessage="No ongoing prayers"
            emptySubtext="Add a prayer request to start your journey"
          />
        </TabsContent>

        <TabsContent value="answered" className="mt-4">
          <PrayerList
            prayers={answeredPrayers}
            isLoading={isLoading}
            onPrayerClick={handlePrayerClick}
            emptyMessage="No answered prayers yet"
            emptySubtext="Keep praying - God is listening"
          />
        </TabsContent>

        <TabsContent value="favorites" className="mt-4">
          <PrayerList
            prayers={favoritePrayers}
            isLoading={isLoading}
            onPrayerClick={handlePrayerClick}
            emptyMessage="No favorite prayers"
            emptySubtext="Mark prayers as favorites to see them here"
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface PrayerListProps {
  prayers: PrayerRequest[];
  isLoading: boolean;
  onPrayerClick: (prayer: PrayerRequest) => void;
  emptyMessage: string;
  emptySubtext: string;
}

function PrayerList({
  prayers,
  isLoading,
  onPrayerClick,
  emptyMessage,
  emptySubtext,
}: PrayerListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-64" />
                </div>
                <Skeleton className="h-6 w-16" />
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>
    );
  }

  if (prayers.length === 0) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        <p>{emptyMessage}</p>
        <p className="text-sm">{emptySubtext}</p>
      </div>
    );
  }

  return (
    <ScrollArea className="h-[calc(100vh-520px)]">
      <div className="space-y-3">
        {prayers.map((prayer) => (
          <Card
            key={prayer.id}
            className="cursor-pointer transition-colors hover:bg-muted/50"
            onClick={() => onPrayerClick(prayer)}
          >
            <CardHeader className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <CardTitle className="truncate text-base">
                      {prayer.title}
                    </CardTitle>
                    {prayer.isFavorite && (
                      <Heart className="h-3 w-3 shrink-0 fill-red-500 text-red-500" />
                    )}
                    {prayer.status === 'Answered' && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-green-500" />
                    )}
                  </div>
                  <CardDescription className="mt-1 line-clamp-2">
                    {prayer.prayerDescription}
                  </CardDescription>
                </div>
                <Badge
                  variant="secondary"
                  className={CATEGORY_COLORS[prayer.category] || CATEGORY_COLORS.other}
                >
                  {CATEGORY_LABELS[prayer.category] || prayer.category}
                </Badge>
              </div>
              <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
                <span>Prayed {prayer.prayerCount} times</span>
                <span>{formatRelativeTime(prayer.createdAt)}</span>
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>
    </ScrollArea>
  );
}

function formatRelativeTime(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return d.toLocaleDateString();
}
