using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Shared.Domain.Events;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Events;

public sealed class ShowtimeCreatedEvent(
    Guid showtimeId,
    Guid auditoriumId,
    Guid movieId,
    FormatType format,
    DateTime startTime,
    DateTime endTime,
    decimal basePriceAmount,
    string basePriceCurrency,
    int totalSeats) : DomainEventBase
{
    public Guid ShowtimeId { get; init; } = showtimeId;
    public Guid AuditoriumId { get; init; } = auditoriumId;
    public Guid MovieId { get; init; } = movieId;
    public FormatType Format { get; init; } = format;
    public DateTime StartTime { get; init; } = startTime;
    public DateTime EndTime { get; init; } = endTime;
    public decimal BasePriceAmount { get; init; } = basePriceAmount;
    public string BasePriceCurrency { get; init; } = basePriceCurrency;
    public int TotalSeats { get; init; } = totalSeats;
}
