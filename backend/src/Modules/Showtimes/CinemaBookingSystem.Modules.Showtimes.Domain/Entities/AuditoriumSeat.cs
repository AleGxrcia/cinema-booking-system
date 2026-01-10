using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Modules.Showtimes.Domain.ValueObjects;
using CinemaBookingSystem.Shared.Domain.Abstractions;
using CinemaBookingSystem.Shared.Domain.Common;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Entities;

public sealed class AuditoriumSeat : Entity<Guid>
{
    public Guid AuditoriumId { get; }
    public SeatLocation Location { get; } = default!;
    public SeatType Type { get; private set; }
    public bool IsEnabled { get; private set; }

    private AuditoriumSeat() { }

    internal AuditoriumSeat(
        Guid id,
        Guid auditoriumId,
        SeatLocation location,
        SeatType type,
        bool isEnabled = true) : base(id)
    {
        if (id == Guid.Empty)
            throw new ArgumentException("Seat ID cannot be empty", nameof(id));

        if (AuditoriumId == Guid.Empty)
            throw new ArgumentException("Auditorium ID cannot be empty", nameof(AuditoriumId));

        if (location is null)
            throw new ArgumentNullException(nameof(location));

        if (!Enum.IsDefined(typeof(SeatType), type))
            throw new ArgumentException($"Invalid seat type: {type}", nameof(type));

        AuditoriumId = auditoriumId;
        Location = location;
        Type = type;
        IsEnabled = isEnabled;
    }

    internal Result Disable()
    {
        if (!IsEnabled)
            return Error.Conflict(
                "AuditoriumSeat.AlreadyDisabled",
                $"Seat {Location.SeatCode} is already disabled");

        IsEnabled = false;
        return Result.Success();
    }

    internal Result Enable()
    {
        if (IsEnabled)
            return Error.Conflict(
                "AuditoriumSeat.AlreadyEnabled",
                $"Seat {Location.SeatCode} is already enabled");

        IsEnabled = true;
        return Result.Success();
    }

    internal Result ChangeType(SeatType newType)
    {
        if (!Enum.IsDefined(typeof(SeatType), newType))
            return Error.Validation("AuditoriumSeat.InvalidType", 
                $"Invalid seat type: {newType}");

        Type = newType;
        return Result.Success();
    }

    public string GetDisplayName() => $"{Location.SeatCode} ({Type})";
}
