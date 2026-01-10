using CinemaBookingSystem.Shared.Domain.Events;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Events;

public sealed class ShowtimeStartedEvent(Guid showtimeId, DateTime startedAt) : DomainEventBase
{
    public Guid ShowtimeId { get; init; } = showtimeId;
    public DateTime StartedAt { get; init; } = startedAt;
}
