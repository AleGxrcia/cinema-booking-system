using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Modules.Showtimes.Domain.Errors;
using CinemaBookingSystem.Modules.Showtimes.Domain.ValueObjects;
using CinemaBookingSystem.Shared.Domain.Abstractions;
using CinemaBookingSystem.Shared.Domain.Common;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Entities;

public sealed class Auditorium : AggregateRoot<Guid>
{
    private const int MinNameLength = 2;
    private const int MaxNameLength = 100;
    private const int MinCapacity = 10;
    private const int MaxCapacity = 500;

    private readonly List<AuditoriumSeat> _seats = [];

    public string Name { get; private set; } = default!;
    public string Number { get; private set; } = default!;
    public AuditoriumType AuditoriumType { get; private set; }
    public bool IsActive { get; private set; }
    
    public IReadOnlyCollection<AuditoriumSeat> Seats => _seats.AsReadOnly();
    public int TotalCapacity => _seats.Count(s => s.IsEnabled);

    private Auditorium() { }

    private Auditorium(
        Guid id, 
        string name, 
        string number,
        AuditoriumType auditoriumType) : base(id)
    {
        Name = name;
        Number = number;
        AuditoriumType = auditoriumType;
        IsActive = true;
    }
    
    public static Result<Auditorium> Create(
        Guid id,
        string name,
        string number,
        AuditoriumType type)
    {
        var nameResult = ValidateName(name);
        if (nameResult.IsFailure)
            return nameResult.Error;

        var numberResult = ValidateNumber(number);
        if (numberResult.IsFailure)
            return numberResult.Error;

        var auditorium = new Auditorium(id, nameResult.Value, numberResult.Value, type);

        return auditorium;
    }

    public Result UpdateName(string name)
    {
        var nameResult = ValidateName(name);
        if (nameResult.IsFailure)
            return nameResult.Error;

        Name = nameResult.Value;
        
        MarkAsUpdated();
        return Result.Success();
    }

    public Result AddSeat(SeatLocation location, SeatType type, bool isEnabled = true)
    {
        if (_seats.Count >= MaxCapacity)
            return Error.Conflict("Auditorium.CapacityReached", 
                $"Auditorium has reached maximum capacity of {MaxCapacity} seats");

        if (_seats.Any(s => s.Location == location))
            return AuditoriumErrors.DuplicateSeat(location.Row, location.Number);

        var seat = new AuditoriumSeat(Guid.NewGuid(), Id, location, type, isEnabled);
        _seats.Add(seat);

        MarkAsUpdated();
        return Result.Success();
    }

    public Result RemoveSeat(Guid seatId)
    {
        var seat = _seats.FirstOrDefault(s => s.Id == seatId);
        if (seat == null)
            return AuditoriumErrors.SeatNotFound(seatId);

        _seats.Remove(seat);
        MarkAsUpdated();

        return Result.Success();
    }

    public Result DisableSeat(Guid seatId)
    {
        var seat = _seats.FirstOrDefault(s => s.Id == seatId);
        if (seat == null)
            return AuditoriumErrors.SeatNotFound(seatId);

        var result = seat.Disable();
        if (result.IsFailure)
            return result.Error;

        MarkAsUpdated();
        return Result.Success();
    }

    public Result EnableSeat(Guid seatId)
    {
        var seat = _seats.FirstOrDefault(s => s.Id == seatId);
        if (seat == null)
            return AuditoriumErrors.SeatNotFound(seatId);

        var result = seat.Enable();
        if (result.IsFailure)
            return result.Error;

        MarkAsUpdated();
        return Result.Success();
    }

    public Result ChangeSeatType(Guid seatId, SeatType newType)
    {
        var seat = _seats.FirstOrDefault(s => s.Id == seatId);
        if (seat == null)
            return AuditoriumErrors.SeatNotFound(seatId);

        if (seat.Type == newType)
            return Result.Success();

        var result = seat.ChangeType(newType);
        if (result.IsFailure)
            return result.Error;

        MarkAsUpdated();
        return Result.Success();
    }

    public Result Activate()
    {
        if (IsActive)
            return AuditoriumErrors.AlreadyActive(Id);

        if (_seats.Count < MinCapacity)
            return Error.Conflict("Auditorium.InsufficientSeats", 
                $"Auditorium must have at least {MinCapacity} seats to be activated");

        var enabledSeats = _seats.Count(s => s.IsEnabled);
        if (enabledSeats < MinCapacity)
            return Error.Conflict("Auditorium.InsufficientEnabledSeats", 
                $"Auditorium must have at least {MinCapacity} enabled seats to be activated");

        IsActive = true;
        MarkAsUpdated();

        return Result.Success();
    }

    public Result Deactivate()
    {
        if (!IsActive)
            return AuditoriumErrors.AlreadyInactive(Id);

        IsActive = false;
        MarkAsUpdated();

        return Result.Success();
    }

    private static Result<string> ValidateName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            return Error.Validation("Auditorium.Name.Empty", "Auditorium name is required");

        if (name.Length < MinNameLength)
            return Error.Validation("Auditorium.Name.TooShort",
                $"Auditorium name must have at least {MinNameLength} characters");

        if (name.Length > MaxNameLength)
            return Error.Validation("Auditorium.Name.TooLong",
                $"Auditorium name cannot exceed {MaxNameLength} characters");

        return name.Trim();
    }

    private static Result<string> ValidateNumber(string number)
    {
        if (string.IsNullOrWhiteSpace(number))
            return Error.Validation("Auditorium.Number.Empty", "Auditorium number is required");

        if (number.Length > 10)
            return Error.Validation("Auditorium.Number.TooLong", 
                "Auditorium number cannot exceed 10 characters");

        return number.Trim();
    }
}
