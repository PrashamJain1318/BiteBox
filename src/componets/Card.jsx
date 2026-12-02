import FoodCard from '../components/common/FoodCard';

export default function Card({ detail }) {
  return <FoodCard dish={detail} variant="grid" />;
}
