using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Modules.Showtimes.Domain.Errors;
using CinemaBookingSystem.Modules.Showtimes.Domain.Events;
using CinemaBookingSystem.Modules.Showtimes.Domain.Extensions;
using CinemaBookingSystem.Modules.Showtimes.Domain.ValueObjects;
using CinemaBookingSystem.Shared.Domain.Abstractions;
using CinemaBookingSystem.Shared.Domain.Common;
using CinemaBookingSystem.Shared.Domain.ValueObjects;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Entities;

public sealed class Showtime : AggregateRoot<Guid>
{
    private readonly List<ShowtimeSeat> _seats = [];

    public Guid MovieId { get; private set; }
    public Guid AuditoriumId { get; private set; }
    public TimeSlot TimeSlot { get; private set; } = default!;
    public FormatType Format { get; private set; }
    public Money BasePrice { get; private set; } = default!;
    public ShowtimeStatus Status { get; private set; }
    public string? CancellationReason { get; private set; }

    public IReadOnlyCollection<ShowtimeSeat> Seats => _seats.AsReadOnly();

    private Showtime() { }

    private Showtime(
        Guid id,
        Guid movieId,
        Guid auditoriumId,
        TimeSlot timeSlot,
        FormatType format,
        Money basePrice) : base(id)
    {
        MovieId = movieId;
        AuditoriumId = auditoriumId;
        TimeSlot = timeSlot;
        Format = format;
        BasePrice = basePrice;
        Status = ShowtimeStatus.Scheduled;
    }

    public static Result<Showtime> Create(
        Guid id,
        Guid movieId,
        Guid auditoriumId,
        TimeSlot timeSlot,
        FormatType format,
        Money basePrice)
    {
        if (movieId == Guid.Empty)
            return Error.Validation("Showtime.MovieId.Empty", "Movie ID is required");

        if (auditoriumId == Guid.Empty)
            return Error.Validation("Showtime.AuditoriumId.Empty", "Auditorium ID is required");

        var showtime = new Showtime(id, movieId, auditoriumId, timeSlot, format, basePrice);

        return showtime;
    }

    internal void MarkAsCreated()
    {
        AddDomainEvent(new ShowtimeCreatedEvent(
            Id,
            AuditoriumId,
            MovieId,
            Format,
            TimeSlot.StartTime,
            TimeSlot.EndTime,
            BasePrice.Amount,
            BasePrice.Currency,
            _seats.Count));
    }

    internal void AddSeatInternal(ShowtimeSeat seat)
    {
        if (seat.ShowtimeId != Id)
        {
            throw new InvalidOperationException("Seat does not belong to this showtime");
        }

        _seats.Add(seat);
    }

    public Result Start()
    {
        var transitionResult = Status.ValidateTransition(ShowtimeStatus.InProgress);
        if (transitionResult.IsFailure)
            return transitionResult.Error;

        var now = DateTime.UtcNow;

        if (now < TimeSlot.StartTime.AddMinutes(-15))
            return Error.Conflict("ShowTime.TooEarlyToStart",
                "Cannot start showtime more than 15 minutes before scheduled time");

        if (now > TimeSlot.StartTime.AddMinutes(30))
            return Error.Conflict("Showtime.TooLateToStart", 
                "Cannot start showtime more than 30 minutes after scheduled time");

        Status = ShowtimeStatus.InProgress;
        MarkAsUpdated();

        AddDomainEvent(new ShowtimeStartedEvent(Id, now));

        return Result.Success();
    }

    public Result Complete()
    {
        var transitionResult = Status.ValidateTransition(ShowtimeStatus.Finished);
        if (transitionResult.IsFailure)
            return transitionResult.Error;

        var now = DateTime.UtcNow;

        if (now < TimeSlot.EndTime.AddMinutes(-10))
            return Error.Conflict("Showtime.TooEarlyToComplete",
                "Cannot complete showtime before its scheduled end time");

        Status = ShowtimeStatus.Finished;
        MarkAsUpdated();

        AddDomainEvent(new ShowtimeCompletedEvent(Id, now));

        return Result.Success();
    }

    public Result Cancel(string reason, bool approveRefunds = false)
    {
        if (string.IsNullOrWhiteSpace(reason))
            return ShowtimeErrors.CancellationReasonRequired();

        if (!Status.AllowsCancellation())
            return Error.Conflict(
                "Showtime.Cancel.InvalidStatus",
                $"Cannot cancel showtime in '{Status}' status");

        var soldSeatsCount = GetSoldSeatsCount();
        
        if (soldSeatsCount > 0 && !approveRefunds)
            return Error.Conflict(
                "Showtime.Cancel.RequiresRefundApproval",
                $"Cannot cancel showtime with {soldSeatsCount} sold seats without refund approval");

        Status = ShowtimeStatus.Cancelled;
        CancellationReason = reason.Trim();
        MarkAsUpdated();

        AddDomainEvent(new ShowtimeCancelledEvent(Id, CancellationReason, DateTime.UtcNow));

        return Result.Success();
    }

    public Result SellSeat(Guid seatId)
    {
        if (Status != ShowtimeStatus.Scheduled)
            return Error.Conflict("Showtime.NotSelling", 
                "Showtime is not available for ticket sales");

        var seat = _seats.FirstOrDefault(s => s.Id == seatId);
        if (seat == null)
            return Error.NotFound("Showtime.SeatNotFound", 
                $"Seat with ID {seatId} not found");

        var result = seat.Sell();
        if (result.IsFailure)
            return result.Error;

        MarkAsUpdated();

        AddDomainEvent(new SeatSoldEvent(
            Id,
            seat.Id,
            seat.Location.SeatCode,
            seat.Type,
            seat.Price.Amount,
            seat.Price.Currency,
            GetSoldSeatsCount(),
            GetAvailableSeatsCount()));

        return Result.Success();
    }

    public Result ReleaseSeat(Guid seatId)
    {
        var seat = _seats.FirstOrDefault(s => s.Id == seatId);
        if (seat == null)
            return Error.NotFound("Showtime.SeatNotFound", 
                $"Seat with ID {seatId} not found");

        var previousStatus = seat.Status;
        var result = seat.Release();
        if (result.IsFailure)
            return result.Error;

        MarkAsUpdated();

        if (previousStatus != SeatStatus.Available)
        {
            AddDomainEvent(new SeatReleasedEvent(
                Id,
                seat.Id,
                seat.Location.SeatCode,
                seat.Type,
                GetAvailableSeatsCount()));
        }

        return Result.Success();
    }

    public Result BlockSeat(Guid seatId)
    {
        var seat = _seats.FirstOrDefault(s => s.Id == seatId);
        if (seat == null)
            return Error.NotFound("Showtime.SeatNotFound", 
                $"Seat with ID {seatId} not found");

        var result = seat.Block();
        if (result.IsFailure)
            return result.Error;

        MarkAsUpdated();

        return Result.Success();
    }

    public Result UnblockSeat(Guid seatId)
    {
        var seat = _seats.FirstOrDefault(s => s.Id == seatId);
        if (seat == null)
            return Error.NotFound("Showtime.SeatNotFound", 
                $"Seat with ID {seatId} not found");

        var result = seat.Unblock();
        if (result.IsFailure)
            return result.Error;

        MarkAsUpdated();

        return Result.Success();
    }

    public Result UpdateSeatPrice(Guid seatId, Money newPrice)
    {
        if (Status != ShowtimeStatus.Scheduled)
            return Error.Conflict("Showtime.CannotModifyPricing",
                "Cannot modify pricing for non-scheduled showtimes");

        var seat = _seats.FirstOrDefault(s => s.Id == seatId);
        if (seat == null)
            return Error.NotFound("Showtime.SeatNotFound",
                $"Seat with ID {seatId} not found");

        var originalPrice = seat.Price;
        var result = seat.UpdatePrice(newPrice);
        if (result.IsFailure)
            return result.Error;

        MarkAsUpdated();

        AddDomainEvent(new SeatPriceAdjustedEvent(
            Id,
            seat.Id,
            seat.Location.SeatCode,
            seat.Type,
            originalPrice.Amount,
            newPrice.Amount,
            newPrice.Currency));

        return Result.Success();
    }

    public Result<ShowtimeSeat> GetSeat(Guid seatId)
    {
        var seat = _seats.FirstOrDefault(s => s.Id == seatId);
        if (seat is null)
            return Error.NotFound(
                "Showtime.Seat.NotFound",
                $"Seat with ID '{seatId}' not found in this showtime");

        return seat;
    }

    public int GetAvailableSeatsCount() => 
        _seats.Count(s => s.Status == SeatStatus.Available);

    public int GetSoldSeatsCount() => 
        _seats.Count(s => s.Status == SeatStatus.Sold);

    public decimal GetTotalRevenue() => 
        _seats.Where(s => s.Status == SeatStatus.Sold)
              .Sum(s => s.Price.Amount);

    public decimal GetPotentialRevenue() =>
        _seats.Sum(s => s.Price.Amount);

    public double GetOccupancyRate()
    {
        var total = _seats.Count;
        if (total == 0) return 0;
        
        var sold = GetSoldSeatsCount();
        return (double)sold / total * 100;
    }
}
