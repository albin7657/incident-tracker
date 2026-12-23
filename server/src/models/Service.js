import mongoose from "mongoose";

// Compares names ignoring case (strength 2 still tells accents apart).
// Queries must pass the same collation to use the index and match its rule.
export const NAME_COLLATION = Object.freeze({ locale: "en", strength: 2 });

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500, default: "" },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// The duplicate-name rule: one service per name, ignoring case
serviceSchema.index({ name: 1 }, { unique: true, collation: NAME_COLLATION });

export const Service = mongoose.model("Service", serviceSchema);
