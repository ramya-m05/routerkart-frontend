"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../services/api";
import { formatOrderNumber } from "../../utils/orderNumber";
import { isUnpaidCheckout } from "../../utils/orderStates";

export default function OrderHistory() {
  const router = useRouter();
  const [allOrders, setOrders] = useState([]);
  // Checkouts that were never paid aren't orders
  const orders = allOrders.filter((o) => !isUnpaidCheckout(o));

  const fetchOrders = async () => {
    try {
      const res = await API.get("/orders");
      setOrders(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetching on mount; setState is called asynchronously in API callback
    fetchOrders();
  }, []);

  return (
    <div style={{ padding: "30px", fontFamily: "'DM Sans', sans-serif" }}>
      <h2>My Orders</h2>

      {orders.length === 0 ? (
        <p>No orders yet</p>
      ) : (
        orders.map((order) => (
          <div key={order._id} style={card}>
            <h4>Order {formatOrderNumber(order)}</h4>
            <p>Status: {order.status}</p>
            {order.shipment?.awb && !order.shipment.cancelledAt && (
              <p>
                AWB {order.shipment.awb} ·{" "}
                <a
                  href={`https://www.delhivery.com/track/package/${encodeURIComponent(order.shipment.awb)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Track on Delhivery
                </a>
              </p>
            )}

            {order.items.map((item, i) => (
              <div key={i} style={row}>
                <div>
                  <span>
                    {item.name} x {item.qty}
                  </span>

                  {/* Review button per product */}
                  {order.status === "Delivered" && (
                    <button
                      onClick={() =>
                        router.push(
                          `/product/${
                            item.productId || item.product || item._id
                          }?review=true`
                        )
                      }
                      style={btn}
                    >
                      Write Review
                    </button>
                  )}
                </div>

                <span>₹{item.price * item.qty}</span>
              </div>
            ))}

            <h3>Total: ₹{order.totalAmount}</h3>
          </div>
        ))
      )}
    </div>
  );
}

const btn = {
  marginTop: "6px",
  padding: "6px 10px",
  background: "#FEE12B",
  border: "none",
  borderRadius: "6px",
  fontWeight: "700",
  cursor: "pointer",
  display: "block",
};
const card = {
  background: "white",
  padding: "20px",
  marginBottom: "15px",
  borderRadius: "10px",
};

const row = {
  display: "flex",
  justifyContent: "space-between",
};
