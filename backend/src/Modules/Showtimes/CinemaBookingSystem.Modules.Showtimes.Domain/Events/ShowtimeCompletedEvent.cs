using CinemaBookingSystem.Shared.Domain.Events;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Events;

public sealed class ShowtimeCompletedEvent(Guid showtimeId, DateTime completedAt) : DomainEventBase
{
    public Guid ShowtimeId { get; init; } = showtimeId;
    public DateTime CompletedAt { get; init; } = completedAt;
}
