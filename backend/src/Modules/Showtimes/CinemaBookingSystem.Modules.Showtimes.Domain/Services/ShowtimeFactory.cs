using CinemaBookingSystem.Modules.Showtimes.Domain.Entities;
using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Modules.Showtimes.Domain.ValueObjects;
using CinemaBookingSystem.Shared.Domain.Common;
using CinemaBookingSystem.Shared.Domain.ValueObjects;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Services;

public sealed class ShowtimeFactory : IShowtimeFactory
{
    public Result<Showtime> CreateShowtime(
        Guid movieId,
        Auditorium auditorium,
        TimeSlot timeSlot,
        FormatType format,
        Money basePrice,
        CancellationToken cancellationToken = default)
    {
        if (!auditorium.IsActive)
            return Result<Showtime>.Failure(
                    Error.Conflict("Auditorium.Inactive",
                        "Cannot create showtime for inactive auditorium"));

        var enabledSeats = auditorium.Seats
            .Where(s => s.IsEnabled)
            .ToList();

        if (enabledSeats.Count == 0)
            return Result<Showtime>.Failure(
                    Error.Conflict("Auditorium.NoSeats",
                        "Auditorium has no enabled seats"));

        var showtimeResult = Showtime.Create(
            Guid.NewGuid(),
            movieId,
            auditorium.Id,
            timeSlot,
            format,
            basePrice);

        if (showtimeResult.IsFailure)
            return Result<Showtime>.Failure(showtimeResult.Error);

        var showtime = showtimeResult.Value;

        foreach (var auditoriumSeat in enabledSeats)
        {
            var seatPrice = basePrice;

            var showtimeSeat = new ShowtimeSeat(
                Guid.NewGuid(),
                showtime.Id,
                auditoriumSeat.Id,
                auditoriumSeat.Location,
                auditoriumSeat.Type,
                seatPrice);

            showtime.AddSeatInternal(showtimeSeat);
        }

        if (showtime.Seats.Count == 0)
            return Result<Showtime>.Failure(
                Error.Conflict(
                    "Showtime.NoSeatsCreated",
                    "Failed to create showtime seats from auditorium"));

        showtime.MarkAsCreated();

        return Result<Showtime>.Success(showtime);
    }
}